"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { PlayerOption } from "@/lib/queries";
import { Face } from "./face";

async function search(text: string, activeOnly: boolean, offset: number, signal: AbortSignal): Promise<PlayerOption[]> {
  const res = await fetch(`/api/players?q=${encodeURIComponent(text)}${activeOnly ? "&active=1" : ""}&offset=${offset}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Type-ahead player search, following the ARIA combobox pattern. */
export function PlayerPicker({ label, selected, onSelect, activeOnly = false }: {
  label: string; selected: string | null; onSelect: (player: PlayerOption) => void; activeOnly?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [found, setFound] = useState<{ text: string; options: PlayerOption[]; done: boolean } | null>(null);
  // The request for the next page, if one is running. A new search or closing the list cancels it.
  const more = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const options = await search(text, activeOnly, 0, abort.signal);
        more.current?.abort();
        more.current = null;
        setFound({ text, options, done: !options.length });
        setIndex(0);
      } catch (err) {
        if (!abort.signal.aborted) {
          console.error("Player search failed", err);
          setFound({ text, options: [], done: true });
        }
      }
    }, 120);
    return () => { clearTimeout(timer); abort.abort(); more.current?.abort(); more.current = null; };
  }, [text, open, activeOnly]);

  const options = found?.options ?? [];
  /** Adds the next page to the list. An empty page means the end. */
  const loadMore = async () => {
    if (!found || found.done || found.text !== text || more.current) return;
    const abort = more.current = new AbortController();
    try {
      const page = await search(text, activeOnly, found.options.length, abort.signal);
      if (abort.signal.aborted) return;
      const known = new Set(found.options.map((p) => p.id));
      const fresh = page.filter((p) => !known.has(p.id));
      setFound({ text, options: [...found.options, ...fresh], done: !fresh.length });
    } catch (err) {
      // The list stays as it is, and scrolling again retries.
      if (!abort.signal.aborted) console.error("Loading more players failed", err);
    } finally {
      if (more.current === abort) more.current = null;
    }
  };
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
              if (!options.length) return;
              const next = (index + (e.key === "ArrowDown" ? 1 : options.length - 1)) % options.length;
              setIndex(next);
              document.getElementById(`${id}-${options[next].id}`)?.scrollIntoView({ block: "nearest" });
            } else if (e.key === "Enter" && open && options[index] && found?.text === text) {
              e.preventDefault();
              choose(options[index]);
            }
          }}
        />
        {open && found && (
          <ul className="options" id={`${id}-list`} role="listbox" aria-label={label}
            // Keeps focus in the input, so dragging the scrollbar does not close the list.
            onMouseDown={(e) => e.preventDefault()}
            onScroll={(e) => { const el = e.currentTarget; if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) loadMore(); }}>
            {options.map((p, i) => (
              <li key={p.id} id={`${id}-${p.id}`} role="option" aria-selected={i === index}
                onMouseEnter={() => setIndex(i)} onMouseDown={() => choose(p)}>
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
