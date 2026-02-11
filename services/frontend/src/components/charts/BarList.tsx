interface BarListItem {
  label: string;
  value: number;
}

interface BarListProps {
  items: BarListItem[];
  valueSuffix?: string;
}

export default function BarList({ items, valueSuffix = "" }: BarListProps) {
  if (items.length === 0) {
    return <p className="text-sm text-soc-muted">No data yet.</p>;
  }

  const max = Math.max(...items.map((item) => item.value), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const width = Math.max(8, (item.value / max) * 100);
        return (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="font-medium text-soc-text">{item.label}</span>
              <span className="font-mono text-soc-muted">
                {item.value}
                {valueSuffix}
              </span>
            </div>
            <div className="h-2 rounded-full bg-soc-accent-soft">
              <div
                className="h-2 rounded-full bg-soc-accent transition-all"
                style={{ width: `${width}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
