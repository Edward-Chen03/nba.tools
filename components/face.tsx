"use client";
/* eslint-disable @next/next/no-img-element -- ESPN's CDN already resizes these */
import { useState } from "react";

/** ESPN serves headshots at any size through its image combiner. */
function headshotUrl(src: string, width: number) {
  const path = src.replace("https://a.espncdn.com", "");
  return `https://a.espncdn.com/combiner/i?img=${path}&w=${width}&h=${Math.round(width * 0.727)}`;
}

export function Face({ name, src, size = 34 }: { name: string; src: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <span className="face" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {initials}
      {src && !failed && <img src={headshotUrl(src, size * 3)} alt="" loading="lazy" onError={() => setFailed(true)} />}
    </span>
  );
}

export function TeamLogo({ src, size = 22 }: { src: string | null; size?: number }) {
  if (!src) return null;
  const path = src.replace("https://a.espncdn.com", "");
  return <img className="logo" src={`https://a.espncdn.com/combiner/i?img=${path}&w=${size * 2}&h=${size * 2}`} alt="" width={size} height={size} loading="lazy" />;
}

/** Large cut-out for the top of a profile. */
export function Portrait({ name, src }: { name: string; src: string | null }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return <img className="shot" src={headshotUrl(src, 420)} alt={name} width={210} height={153} onError={() => setFailed(true)} />;
}
