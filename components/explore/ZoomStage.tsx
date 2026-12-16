"use client";
import { useState } from "react";

const c = (n: string) => `zoom-stage-module__dOxfrq__${n}`;

/** Scales its server-rendered children (house, floor or room view) with zoom controls. */
export function ZoomStage({ children }: { children: React.ReactNode }) {
  const [scale, setScale] = useState(1);
  const [clean, setClean] = useState(false);
  const pct = Math.round(scale * 100);
  return (
    <div className={c("wrap")}>
      <div className={c("toolbar")}>
        <button className="small-button" type="button" aria-label="Zoom out" disabled={scale <= 0.5}
          onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}>−</button>
        <button className="small-button" type="button" aria-label="Zoom in" disabled={scale >= 2.5}
          onClick={() => setScale((s) => Math.min(2.5, +(s + 0.25).toFixed(2)))}>+</button>
        <button className="small-button" type="button" onClick={() => setScale(1)}>Fit</button>
        <button className="small-button" type="button" aria-pressed={clean} onClick={() => setClean((v) => !v)}>
          {clean ? "Show labels" : "Clean view"}
        </button>
        <span className="muted">{pct}%</span>
      </div>
      <div className={c("stage") + (clean ? " " + c("clean") : "")}>
        <div className={c("canvas")} style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
