"use client";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export interface MatchupQuestion {
  a: string; b: string;
  /** "a" or "b" for the home team, "n" for a neutral court, "" to follow the next scheduled meeting. */
  at: string;
}
const keyOf = (q: MatchupQuestion) => [q.a, q.b, q.at].join("|");

/** Two teams and a venue. Like the player form, nothing is worked out until Calculate is pressed. */
export function MatchupForm({ asked, teams, children }: {
  asked: MatchupQuestion; teams: { id: number; name: string }[]; children: React.ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState(asked);
  const [seen, setSeen] = useState(keyOf(asked));
  const [problem, setProblem] = useState("");
  if (seen !== keyOf(asked)) {
    setSeen(keyOf(asked));
    setDraft(asked);
  }
  const { a, b, at } = draft;
  const nameOf = (id: string) => teams.find((t) => String(t.id) === id)?.name;

  const change = (part: Partial<MatchupQuestion>) => { setProblem(""); setDraft({ ...draft, ...part }); };
  const calculate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!a || !b) return setProblem("Pick two teams.");
    if (a === b) return setProblem("Pick two different teams.");
    start(() => router.push(`${path}?view=teams&a=${a}&b=${b}${at ? `&at=${at}` : ""}`, { scroll: false }));
  };
  const hasAnswer = !!asked.a && !!asked.b;
  const stale = hasAnswer && keyOf(draft) !== keyOf(asked);
  const picker = (label: string, value: string, set: (v: string) => void) => (
    <label className="field">{label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        <option value="">Choose a team</option>
        {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </label>
  );

  return (
    <>
      <form className="panel ask matchup-ask" noValidate onSubmit={calculate}>
        <div className="ask-line">
          {picker("Team", a, (v) => change({ a: v }))}
          <button type="button" className="btn icon" aria-label="Swap teams" title="Swap teams"
            onClick={() => change({ a: b, b: a, at: at === "a" ? "b" : at === "b" ? "a" : at })}>⇄</button>
          {picker("Opponent", b, (v) => change({ b: v }))}
          <label className="field">Venue
            <select value={at} onChange={(e) => change({ at: e.target.value })}>
              <option value="">Next scheduled meeting</option>
              <option value="a">{nameOf(a) ? `At ${nameOf(a)}` : "Team at home"}</option>
              <option value="b">{nameOf(b) ? `At ${nameOf(b)}` : "Opponent at home"}</option>
              <option value="n">Neutral court</option>
            </select>
          </label>
          <button type="submit" className="btn primary" aria-disabled={pending}>{pending ? "Calculating…" : "Calculate"}</button>
        </div>
        <p role="alert" className="problem">{problem}</p>
      </form>
      <div className="answers" data-stale={stale} inert={stale}>{children}</div>
    </>
  );
}
