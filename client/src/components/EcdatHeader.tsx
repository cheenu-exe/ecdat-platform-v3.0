import { ChevronRight } from "lucide-react";

export function EcdatHeader({ title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="ecdat-page-heading"><h1>{title}</h1><p>{description}</p></header>;
}

export function Breadcrumb({ section }: { section: string }) {
  return <div className="ecdat-breadcrumb"><span>Workspace</span><ChevronRight className="h-3 w-3" /><span>{section}</span></div>;
}
