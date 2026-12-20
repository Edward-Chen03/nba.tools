"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { STAT_KEYS, STAT_NAMES, type StatKey } from "@/lib/foresight";
import { PlayerPicker } from "./player-picker";

interface Question { player: { id: number; name: string } | null; stats: StatKey[]; side: string; line: string }
const keyOf = (q: Question) => [q.player?.id, q.stats.join(), q.side, q.line].join("|");

/**
 * Nothing is worked out until Calculate is pressed. `children` is the answer to the question in the URL,
 * so it is hidden as soon as the form asks something else.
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

  const change = (part: Partial<Question>) => { setProblem(""); setDraft({ ...draft, ...part }); };
  const calculate = (e: React.FormEvent) => {
    e.preventDefault();
    const { player, stats, side, line } = draft;
    const n = Number(line);
    if (!player) return setProblem("Pick a player first.");
    if (!stats.length) return setProblem("Pick at least one stat.");
    if (!line.trim() || !Number.isInteger(n) || n < 0 || n > 200) return setProblem("Enter a line: a whole number from 0 to 200.");
    start(() => router.push(`${path}?player=${player.id}&stat=${stats.join()}&side=${side}&line=${n}`, { scroll: false }));
  };

  return (
    <>
      <form className="section" noValidate onSubmit={calculate}>
        <fieldset className="chips">
          <legend>Stats, added together</legend>
          {STAT_KEYS.map((k) => (
            <label key={k}>
              <input type="checkbox" checked={draft.stats.includes(k)}
                onChange={(e) => change({ stats: STAT_KEYS.filter((s) => (s === k ? e.target.checked : draft.stats.includes(s))) })} />
              {STAT_NAMES[k]}
            </label>
          ))}
        </fieldset>
        <div className="controls">
          <PlayerPicker label="Player" selected={draft.player?.name ?? null} activeOnly onSelect={(p) => change({ player: { id: p.id, name: p.name } })} />
          <label className="field">Comparison
            <select value={draft.side} onChange={(e) => change({ side: e.target.value })}>
              <option value="over">At least</option><option value="under">At most</option><option value="exactly">Exactly</option>
            </select>
          </label>
          <label className="field">Line
            <input type="number" inputMode="numeric" min={0} max={200} step={1} placeholder="e.g. 25" style={{ width: 100 }}
              value={draft.line} onChange={(e) => change({ line: e.target.value })} />
          </label>
          <button type="submit" className="btn primary" aria-disabled={pending}>{pending ? "Calculating…" : "Calculate"}</button>
        </div>
        <p role="alert" className="problem">{problem}</p>
      </form>
      {keyOf(draft) === keyOf(asked) ? children : <p className="empty">Press Calculate to see the chance.</p>}
    </>
  );
}
