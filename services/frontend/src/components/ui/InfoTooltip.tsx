import { useState } from "react";

export function InfoTooltip({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative ml-auto cursor-help"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
    >
      <span className="flex h-5 w-5 items-center justify-center rounded-full border border-soc-border text-[11px] text-soc-muted hover:border-soc-accent hover:text-soc-accent">
        ?
      </span>
      {visible && (
        <span className="absolute right-0 top-7 z-50 w-64 rounded-lg border border-soc-border bg-soc-card p-3 text-xs leading-relaxed text-soc-text shadow-lg">
          {text}
        </span>
      )}
    </span>
  );
}
