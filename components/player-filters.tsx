"use client";
import { useOptimistic, useRef } from "react";
import { ParamSelect, useParamSetter } from "./params";

export function PlayerFilters({ q, team, position, all, teams }: {
  q: string; team: number; position: string; all: boolean; teams: { value: number; label: string }[];
}) {
  const { set, pending } = useParamSetter();
  const [everyone, setEveryone] = useOptimistic(all);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  return (
    <div className="controls">
      <label className="field" data-pending={pending}>
        Name
        <input type="search" defaultValue={q} placeholder="Search players" style={{ width: 260 }}
          onChange={(e) => {
            const value = e.target.value;
            clearTimeout(timer.current);
            timer.current = setTimeout(() => set({ q: value, page: null }), 250);
          }} />
      </label>
      <ParamSelect label="Team" param="team" value={team || ""} options={[{ value: "", label: "All teams" }, ...teams]} reset={["page"]} />
      <ParamSelect label="Position" param="position" value={position} reset={["page"]}
        options={[{ value: "", label: "All positions" }, { value: "G", label: "Guards" }, { value: "F", label: "Forwards" }, { value: "C", label: "Centers" }]} />
      <label className="check"><input type="checkbox" checked={everyone} onChange={(e) => {
        const checked = e.target.checked;
        set({ all: checked ? 1 : null, page: null }, () => setEveryone(checked));
      }} />Include former players</label>
    </div>
  );
}
