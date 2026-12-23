import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Keep detailed evidence one keyboard-accessible action away without clipping it. */
export function DetailDisclosure({ label, children, className }: {
  label: string; children: ReactNode; className?: string;
}) {
  return <details className={cn("ecdat-disclosure", className)}>
    <summary><ChevronRight aria-hidden="true" className="ecdat-disclosure-icon" /><span>{label}</span></summary>
    <div className="ecdat-disclosure-content">{children}</div>
  </details>;
}
