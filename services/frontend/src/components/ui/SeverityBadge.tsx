interface SeverityBadgeProps {
  score: number | null | undefined;
}

function resolveTone(score: number) {
  if (score >= 8) return "bg-soc-critical/10 text-soc-critical border-soc-critical/40";
  if (score >= 5) return "bg-soc-high/10 text-soc-high border-soc-high/40";
  return "bg-soc-low/10 text-soc-low border-soc-low/40";
}

export default function SeverityBadge({ score }: SeverityBadgeProps) {
  const value = score ?? 0;
  return (
    <span
      className={`inline-flex min-w-14 items-center justify-center rounded-md border px-2 py-1 text-xs font-semibold ${resolveTone(
        value
      )}`}
    >
      {value}/10
    </span>
  );
}
