import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Compass, ChevronLeft, ChevronRight, X } from "lucide-react";

export type TourStep = { title: string; description: string; selector: string };
export function tourPlacement(rect: { top: number; bottom: number; left: number; right: number } | null, viewportWidth: number, viewportHeight: number, cardHeight: number) {
  const width = Math.min(360, viewportWidth - 24);
  if (!rect) return { left: Math.max(12, (viewportWidth - width) / 2), top: Math.max(12, (viewportHeight - cardHeight) / 2), width };
  const below = rect.bottom + 12;
  const above = rect.top - cardHeight - 12;
  const top = below + cardHeight <= viewportHeight - 12 ? below : above >= 12 ? above : Math.max(12, viewportHeight - cardHeight - 12);
  const left = Math.max(12, Math.min(rect.left, viewportWidth - width - 12));
  return { top, left, width };
}

export function AnchoredPageTour({ steps, routeKey }: { steps: TourStep[]; routeKey: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [screen, setScreen] = useState({ w: 0, h: 0 });
  const [cardHeight, setCardHeight] = useState(190);
  const trigger = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const current = steps[index];
  useEffect(() => { setOpen(false); setIndex(0); }, [routeKey]);
  useEffect(() => {
    if (!open || !current) return;
    let target: Element | null = null;
    const refresh = () => {
      target = document.querySelector(current.selector);
      const bounds = target?.getBoundingClientRect();
      setRect(bounds && bounds.width > 0 && bounds.height > 0 ? bounds : null);
      setScreen({ w: innerWidth, h: innerHeight });
      if (card.current) setCardHeight(card.current.offsetHeight);
    };
    target = document.querySelector(current.selector);
    if (target instanceof HTMLButtonElement && target.hasAttribute("data-tour-activate")) target.click();
    target?.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    refresh();
    card.current?.focus();
    const observer = new ResizeObserver(refresh);
    if (target) observer.observe(target);
    if (card.current) observer.observe(card.current);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("scroll", refresh, true);
    window.addEventListener("resize", refresh);
    window.addEventListener("keydown", onKey);
    return () => { observer.disconnect(); document.removeEventListener("scroll", refresh, true); window.removeEventListener("resize", refresh); window.removeEventListener("keydown", onKey); };
  }, [open, current]);
  const finish = () => { setOpen(false); trigger.current?.focus(); };
  const placement = tourPlacement(rect, screen.w || 360, screen.h || 640, cardHeight);
  const highlight = rect ? { top: Math.max(4, rect.top - 4), left: Math.max(4, rect.left - 4), width: Math.min(screen.w - Math.max(4, rect.left - 4) - 4, rect.width + 8), height: Math.min(screen.h - Math.max(4, rect.top - 4) - 4, rect.height + 8) } : null;
  return <><Button ref={trigger} type="button" variant="ghost" size="icon-sm" onClick={() => { setIndex(0); setOpen(true); }} aria-label="Start visual page tour" title="Visual page tour" className="ecdat-toolbar-button"><Compass /></Button>
    {open && current && createPortal(<div className="ecdat-tour-layer">
      {highlight && highlight.width > 0 && highlight.height > 0 ? <div aria-hidden="true" className="ecdat-tour-spotlight" style={highlight} /> : <div aria-hidden="true" className="ecdat-tour-dim" />}
      <div ref={card} role="dialog" aria-modal="false" aria-label="Visual page tour" tabIndex={-1} className="ecdat-tour-card" style={placement}>
        <div className="flex items-center justify-between"><span className="ecdat-label">Step {index + 1} of {steps.length}</span><Button variant="ghost" size="icon-sm" onClick={finish} aria-label="Close tour"><X /></Button></div>
        <h3 className="font-semibold text-base">{current.title}</h3><p className="text-sm ecdat-label">{current.description}</p>
        {!rect && <p className="ecdat-label">This area is not available in the current assessment state.</p>}
        <div className="flex items-center justify-between gap-2 mt-3"><Button variant="ghost" size="sm" onClick={finish}>Skip</Button><div className="flex gap-1">{index > 0 && <Button size="sm" variant="outline" onClick={() => setIndex(i => i - 1)}><ChevronLeft /> Back</Button>}<Button size="sm" onClick={() => index === steps.length - 1 ? finish() : setIndex(i => i + 1)}>{index === steps.length - 1 ? "Finish" : "Next"}<ChevronRight /></Button></div></div>
      </div></div>, document.body)}
  </>;
}
