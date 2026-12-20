"use client";
import { useId, useRef, useState } from "react";
import { MILESTONES, STAT_NAMES, statName, type Milestone, type StatKey } from "@/lib/foresight";

const COMBOS: StatKey[][] = [["pts", "reb", "ast"], ["pts", "reb"], ["pts", "ast"], ["reb", "ast"], ["stl", "blk"]];
const GROUPS: [string, StatKey[]][] = [
  ["Main", ["pts", "reb", "ast", "tpm", "stl", "blk", "tov"]],
  ["Shooting", ["fgm", "fga", "tpa", "ftm", "fta"]],
  ["Other", ["orb", "drb", "pf"]],
];
const MAX_STATS = 6;

/** The chosen stats as tags in one box, with a menu that stays open while stats are ticked. */
export function StatPicker({ stats, milestone, onChange }: {
  stats: StatKey[]; milestone: Milestone | null; onChange: (stats: StatKey[], milestone: Milestone | null) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const chosen = milestone ? [] : stats;
  const full = chosen.length >= MAX_STATS;

  const close = () => { setOpen(false); trigger.current?.focus(); };
  const toggle = (k: StatKey) => onChange(chosen.includes(k) ? chosen.filter((s) => s !== k) : [...chosen, k], null);
  // The tag that had focus is about to go, so hand focus on.
  const remove = (next: StatKey[]) => { onChange(next, null); trigger.current?.focus(); };

  return (
    <div className="field statpicker" role="group" aria-labelledby={`${id}-label`}
      onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === "Escape" && open) { e.preventDefault(); close(); } }}>
      <span id={`${id}-label`}>Stats{chosen.length > 1 && ", added together"}</span>
      <div className="statbox" onClick={(e) => { if (e.target === e.currentTarget) setOpen(!open); }}>
        {milestone && <button type="button" className="tag" aria-label={`Remove ${MILESTONES[milestone].name}`} onClick={() => remove([])}>{MILESTONES[milestone].name}<i aria-hidden>×</i></button>}
        {chosen.map((k) => (
          <button key={k} type="button" className="tag" aria-label={`Remove ${STAT_NAMES[k]}`} onClick={() => remove(chosen.filter((s) => s !== k))}>{STAT_NAMES[k]}<i aria-hidden>×</i></button>
        ))}
        <button ref={trigger} type="button" className="more" aria-expanded={open} aria-controls={`${id}-menu`} onClick={() => setOpen(!open)}>
          {milestone ? "Change" : chosen.length ? "Add a stat" : "Choose stats"}<i aria-hidden>▾</i>
        </button>
      </div>
      {open && (
        <>
          <div className="scrim" onClick={() => setOpen(false)} />
          <div className="statmenu" id={`${id}-menu`}>
            <div className="statmenu-body">
              <section>
                <h3>Combos</h3>
                <div className="quick">
                  {COMBOS.map((c) => (
                    <button key={c.join()} type="button" aria-pressed={c.join() === chosen.join()} onClick={() => { onChange(c, null); close(); }}>{statName(c)}</button>
                  ))}
                  {(Object.keys(MILESTONES) as Milestone[]).map((m) => (
                    <button key={m} type="button" aria-pressed={m === milestone} onClick={() => { onChange([], m); close(); }}>{MILESTONES[m].name}</button>
                  ))}
                </div>
              </section>
              {GROUPS.map(([name, keys]) => (
                <fieldset key={name}>
                  <legend>{name}</legend>
                  {keys.map((k) => (
                    <label key={k}><input type="checkbox" checked={chosen.includes(k)} disabled={full && !chosen.includes(k)} onChange={() => toggle(k)} />{STAT_NAMES[k]}</label>
                  ))}
                </fieldset>
              ))}
            </div>
            <div className="statmenu-foot">
              <span>{full ? `${MAX_STATS} is the most you can add` : milestone ? "Ticking a stat replaces your combo" : `${chosen.length} of ${MAX_STATS} chosen`}</span>
              <button type="button" className="btn" onClick={close}>Done</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
