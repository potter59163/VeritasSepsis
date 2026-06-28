export const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
export const f3 = (x: number) => x.toFixed(3);
export const f4 = (x: number) => x.toFixed(4);

export function riskBand(p: number): { label: string; tone: "ok" | "watch" | "alarm" } {
  if (p >= 0.5) return { label: "High risk", tone: "alarm" };
  if (p >= 0.2) return { label: "Elevated", tone: "watch" };
  return { label: "Low risk", tone: "ok" };
}

// human label for a feature column like phys__heart_rate__last
export function featureLabel(col: string): string {
  const [kind, varName, agg] = col.split("__");
  const v = (varName || "").replace(/_/g, " ");
  const pretty: Record<string, string> = {
    sbp: "systolic BP", dbp: "diastolic BP", map: "mean art. pressure",
    spo2: "SpO₂", wbc: "WBC", resp_rate: "resp. rate", heart_rate: "heart rate",
  };
  const name = pretty[varName] || v;
  if (kind === "obs") {
    const k: Record<string, string> = { count: "measurement freq.", interval: "time since measured", missing: "not measured" };
    return `${name} — ${k[agg] || agg}`;
  }
  return `${name} (${agg})`;
}
