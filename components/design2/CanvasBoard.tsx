"use client";
import { useRef, useState } from "react";
import { saveCanvasPositions } from "@/lib/queries/design2-actions";

export type CanvasCard = { id: string; label: string; detail?: string; kind: string; color: string | null; imagePath?: string | null; x: number; y: number; w: number; h: number };

/** Free-form board. Positions are presentation only; they are saved when a card is dropped. */
export function CanvasBoard({ pageId, width, height, background, cards }: {
  pageId: string; width: number; height: number; background: string; cards: CanvasCard[];
}) {
  const [items, setItems] = useState(cards);
  const [saving, setSaving] = useState(false);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);

  function onDown(e: React.PointerEvent, it: CanvasCard) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    drag.current = { id: it.id, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    const board = boardRef.current;
    if (!d || !board) return;
    const b = board.getBoundingClientRect();
    const x = Math.max(0, Math.min(width - 40, e.clientX - b.left - d.dx));
    const y = Math.max(0, Math.min(height - 40, e.clientY - b.top - d.dy));
    setItems((prev) => prev.map((it) => (it.id === d.id ? { ...it, x: Math.round(x), y: Math.round(y) } : it)));
  }

  async function onUp() {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const it = items.find((i) => i.id === d.id);
    if (!it) return;
    setSaving(true);
    try {
      await saveCanvasPositions(pageId, [{ id: it.id, x: it.x, y: it.y }]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel">
      <p className="muted">{saving ? "Saving position…" : "Drag a card to move it. Positions save when you let go."}</p>
      <div
        ref={boardRef}
        onPointerMove={onMove}
        onPointerUp={onUp}
        style={{ position: "relative", width, height, maxWidth: "100%", background, border: "1px solid #ddd", overflow: "auto", touchAction: "none" }}
      >
        {items.map((it) => (
          <div
            key={it.id}
            onPointerDown={(e) => onDown(e, it)}
            style={{
              position: "absolute", left: it.x, top: it.y, width: it.w, minHeight: it.h,
              background: it.kind === "swatch" ? it.color ?? "#ccc" : it.kind === "note" ? "#fff8c4" : "#fff",
              border: "1px solid #bbb", borderRadius: 6, padding: 8, cursor: "grab", boxShadow: "0 1px 3px rgba(0,0,0,.12)",
              userSelect: "none",
            }}
          >
            <small className="muted">{it.kind}</small>
            {it.imagePath ? <img src={it.imagePath} alt={it.label} draggable={false} style={{ width: "100%", borderRadius: 4 }} /> : null}
            <div><strong>{it.label}</strong></div>
            {it.detail ? <div className="muted">{it.detail}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
