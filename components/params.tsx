"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useTransition } from "react";

export type Changes = Record<string, string | number | null>;

/** Page state lives in the URL, so every view can be shared and the back button works. */
export function useParamSetter() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  /** `now` runs inside the transition: use it to show the new value before the server answers. */
  const set = (changes: Changes, now?: () => void) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v === null || v === "") next.delete(k);
      else next.set(k, String(v));
    }
    start(() => {
      now?.();
      router.replace(`${path}?${next}`, { scroll: false });
    });
  };
  return { set, pending };
}

export function ParamSelect({ label, param, value, options, reset = [] }: {
  label: string; param: string; value: string | number;
  options: { value: string | number; label: string }[];
  /** Other parameters to clear when this one changes. */
  reset?: string[];
}) {
  const { set, pending } = useParamSetter();
  const [shown, setShown] = useOptimistic(value);
  return (
    <label className="field" data-pending={pending}>
      {label}
      <select value={shown} onChange={(e) => {
        const choice = e.target.value;
        set({ ...Object.fromEntries(reset.map((r) => [r, null])), [param]: choice }, () => setShown(choice));
      }}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
