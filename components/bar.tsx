export function Bar({ value }: { value: number }) {
  return (
    <div style={{ height: 8, background: "var(--line)", borderRadius: 999, overflow: "hidden", marginTop: 4 }}>
      <div style={{ width: `${Math.min(100, Math.max(0, value))}%`, height: "100%", background: value >= 100 ? "#16a34a" : "var(--accent)" }} />
    </div>
  );
}
