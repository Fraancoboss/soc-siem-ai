interface StatCardProps {
  label: string;
  value: string | number;
  tone?: "default" | "accent";
}

export default function StatCard({ label, value, tone = "default" }: StatCardProps) {
  return (
    <div
      className={`rounded-xl border p-4 shadow-panel ${
        tone === "accent"
          ? "border-soc-accent bg-gradient-to-br from-soc-accent to-soc-accent/80 text-white"
          : "border-soc-border bg-soc-card text-soc-text"
      }`}
    >
      <p
        className={`text-xs uppercase tracking-[0.12em] ${
          tone === "accent" ? "text-white/90" : "text-soc-muted"
        }`}
      >
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
    </div>
  );
}
