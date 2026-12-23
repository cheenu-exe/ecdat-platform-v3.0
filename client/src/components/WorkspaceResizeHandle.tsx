import { useRef } from "react";

export function clampWorkspaceWidth(value: number, min: number, max: number) {
  return Math.round(Math.max(min, Math.min(max, value)));
}

export function WorkspaceResizeHandle({ label, width, min, max, reverse = false, onResize, className = "" }: {
  label: string; width: number; min: number; max: number; reverse?: boolean; onResize: (width: number) => void; className?: string;
}) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const resize = (value: number) => onResize(clampWorkspaceWidth(value, min, max));
  return <div role="separator" tabIndex={0} aria-label={label} aria-orientation="vertical" aria-valuemin={min} aria-valuemax={max} aria-valuenow={width}
    className={`ecdat-resize-handle ${className}`}
    onPointerDown={event => { event.preventDefault(); event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, width }; }}
    onPointerMove={event => { if (drag.current) resize(drag.current.width + (event.clientX - drag.current.x) * (reverse ? -1 : 1)); }}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
    onKeyDown={event => {
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        resize(event.key === "Home" ? min : event.key === "End" ? max : width + (event.key === "ArrowRight" ? 16 : -16) * (reverse ? -1 : 1));
      }
    }} />;
}
