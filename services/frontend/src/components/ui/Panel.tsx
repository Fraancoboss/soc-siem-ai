import type { PropsWithChildren, ReactNode } from "react";
import { InfoTooltip } from "./InfoTooltip";

interface PanelProps extends PropsWithChildren {
  title: string;
  tooltip?: string;
  right?: ReactNode;
  className?: string;
  bodyClassName?: string;
}

export default function Panel({
  title,
  tooltip,
  right,
  children,
  className,
  bodyClassName
}: PanelProps) {
  return (
    <section
      className={`rounded-xl border border-soc-border bg-soc-card p-3 shadow-panel ${className ?? ""}`}
    >
      <header className="mb-2 flex items-center gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-soc-muted">
          {title}
        </h2>
        {tooltip && <InfoTooltip text={tooltip} />}
        {right}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
