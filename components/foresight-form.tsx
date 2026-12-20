"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Milestone, StatKey } from "@/lib/foresight";
import { PlayerPicker } from "./player-picker";
import { StatPicker } from "./stat-picker";

interface Question {
  player: { id: number; name: string } | null;
  /** Ignored when there is a milestone, which is a yes-or-no question without a line. */
  stats: StatKey[]; milestone: Milestone | null; side: string; line: string;
}
const keyOf = (q: Question) => [q.player?.id, ...(q.milestone ? [q.milestone] : [q.stats.join(), q.side, q.line])].join("|");

/**
 * Nothing is worked out until Calculate is pressed. `children` is the answer to the question in the URL,
 * so it is faded as soon as the form asks something else. It keeps its place, so the page does not jump.
 */
export function ForesightForm({ asked, children }: { asked: Question; children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState(asked);
  const [seen, setSeen] = useState(keyOf(asked));
  const [problem, setProblem] = useState("");
  // Follow the URL when it changes underneath the form: the back button, or a link to another line.
  if (seen !== keyOf(asked)) {
    setSeen(keyOf(asked));
    setDraft(asked);
  }
  const { player, stats, milestone, side, line } = draft;

  const change = (part: Partial<Question>) => { setProblem(""); setDraft({ ...draft, ...part }); };
  const calculate = (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(line);
    if (!player) return setProblem("Pick a player first.");
    if (!milestone) {
      if (!stats.length) return setProblem("Pick at least one stat.");
      if (!line.trim() || !Number.isInteger(n * 2) || n < 0 || n > 200) return setProblem("Enter a line from 0 to 200, such as 25 or 24.5.");
      if (side === "exactly" && !Number.isInteger(n)) return setProblem("An exact total has to be a whole number.");
    }
    const question = milestone ? `stat=${milestone}` : `stat=${stats.join()}&side=${side}&line=${n}`;
    start(() => router.push(`${path}?player=${player.id}&${question}`, { scroll: false }));
  };
  const hasAnswer = !!asked.player && (!!asked.milestone || asked.line !== "");
  const stale = hasAnswer && keyOf(draft) !== keyOf(asked);

  return (
    <>
      <form className="panel ask" noValidate onSubmit={calculate}>
        <PlayerPicker label="Player" selected={player?.name ?? null} activeOnly onSelect={(p) => change({ player: { id: p.id, name: p.name } })} />
        <StatPicker stats={stats} milestone={milestone} onChange={(stats, milestone) => change({ stats, milestone })} />
        <div className="ask-line">
          <label className="field">Comparison
            <select value={side} disabled={!!milestone} onChange={(e) => change({ side: e.target.value })}>
              <option value="over">Over / at least</option><option value="under">Under / at most</option><option value="exactly">Exactly</option>
            </select>
          </label>
          <label className="field">Line
            <input type="number" inputMode="decimal" min={0} max={200} step={0.5} placeholder={milestone ? "Not needed" : "e.g. 24.5"} disabled={!!milestone}
              value={milestone ? "" : line} onChange={(e) => change({ line: e.target.value })} />
          </label>
          <button type="submit" className="btn primary" aria-disabled={pending}>{pending ? "Calculating…" : "Calculate"}</button>
        </div>
        <p role="alert" className="problem">{problem}</p>
      </form>
      <div className="answers" data-stale={stale} inert={stale}>{children}</div>
    </>
  );
}
