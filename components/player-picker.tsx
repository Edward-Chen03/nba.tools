"use client";
import { useEffect, useId, useState } from "react";
import type { PlayerOption } from "@/lib/queries";
import { Face } from "./face";

/** Type-ahead player search, following the ARIA combobox pattern. */
export function PlayerPicker({ label, selected, onSelect, activeOnly = false }: {
  label: string; selected: string | null; onSelect: (player: PlayerOption) => void; activeOnly?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<{ text: string; options: PlayerOption[] } | null>(null);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/players?q=${encodeURIComponent(text)}${activeOnly ? "&active=1" : ""}`, { signal: abort.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        setFound({ text, options: await res.json() });
        setIndex(0);
      } catch (err) {
        if (!abort.signal.aborted) {
          console.error("Player search failed", err);
          setFound({ text, options: [] });
        }
      }
    }, 120);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [text, open, activeOnly]);

  const options = found?.options ?? [];
  const choose = (p: PlayerOption) => { setOpen(false); setText(""); onSelect(p); };

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="picker" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setOpen(false); setText(""); } }}>
        <input
          id={id} type="text" role="combobox" autoComplete="off" spellCheck={false}
          aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && options[index] ? `${id}-${options[index].id}` : undefined}
          placeholder="Search players" value={open ? text : (selected ?? "")}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              if (options.length) setIndex((index + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length);
            } else if (e.key === "Enter" && open && options[index] && found?.text === text) {
              e.preventDefault();
              choose(options[index]);
            }
          }}
        />
        {open && found && (
          <ul className="options" id={`${id}-list`} role="listbox" aria-label={label}>
            {options.map((p, i) => (
              <li key={p.id} id={`${id}-${p.id}`} role="option" aria-selected={i === index}
                onMouseEnter={() => setIndex(i)} onMouseDown={(e) => { e.preventDefault(); choose(p); }}>
                <Face name={p.name} src={p.headshot} size={28} />
                <span>{p.name}</span>
                <span>{p.team ?? p.last_season}</span>
              </li>
            ))}
            {!options.length && <li role="option" aria-selected={false} aria-disabled>No players found</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
