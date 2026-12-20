"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="section" style={{ justifyItems: "start" }}>
      <h1>This page did not load</h1>
      <p>The statistics database did not respond. It is usually back within a minute.</p>
      <button className="btn primary" onClick={reset}>Try again</button>
    </div>
  );
}
