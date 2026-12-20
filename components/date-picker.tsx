"use client";
import { useParamSetter } from "./params";

export function DatePicker({ date }: { date: string }) {
  const { set, pending } = useParamSetter();
  return (
    <label className="field" data-pending={pending}>
      Date
      <input key={date} type="date" min="1993-11-05" defaultValue={date} onChange={(e) => { if (e.target.value > "1993") set({ date: e.target.value }); }} />
    </label>
  );
}
