export const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
export const f3 = (x: number) => x.toFixed(3);
export const f4 = (x: number) => x.toFixed(4);

// Honest risk display: a properly calibrated model never truly outputs exactly
// 100% or 0% — clamp the extremes to ">99%" / "<1%" (standard for clinical risk
// tools) so the readout reinforces, rather than contradicts, the calibration story.
export const riskNum = (x: number, d = 0): string =>
  x >= 0.995 ? ">99" : x <= 0.005 ? "<1" : (x * 100).toFixed(d);
export const riskPct = (x: number, d = 1): string =>
  x >= 0.995 || x <= 0.005 ? `${riskNum(x)}%` : `${(x * 100).toFixed(d)}%`;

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
    return `${name} · ${k[agg] || agg}`;
  }
  return `${name} (${agg})`;
}
