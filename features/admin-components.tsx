import type { ReactNode } from "react";

type Metric = [value: string, label: string, detail: string];
export function MetricGrid({ items }: { items: Metric[] }) {
  return <section className="kpis" aria-label="Summary metrics">{items.map(([value, title, detail]) => <article key={title}><small>{title}</small><strong>{value}</strong><em>{detail}</em></article>)}</section>;
}
export function PageHeader({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-head"><small>{eyebrow}</small><h1>{title}</h1><p>{description}</p></div>;
}
export function StatusBadge({ value, children }: { value: string; children?: ReactNode }) {
  const normalized = value.toLowerCase().replaceAll(" ", "_");
  return <span className={`status status-${normalized}`}><span aria-hidden="true">● </span>{children ?? value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</span>;
}
export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><i aria-hidden="true">g</i><h3>{title}</h3><p>{description}</p></div>;
}
export function SectionContainer({ title, description, children, className = "" }: { title: string; description?: string; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><header><span><h2>{title}</h2>{description && <small>{description}</small>}</span></header>{children}</section>;
}
export function TableFrame({ children, label }: { children: ReactNode; label: string }) {
  return <div className="table-frame" role="region" aria-label={label}>{children}</div>;
}