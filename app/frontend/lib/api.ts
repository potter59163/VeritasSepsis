import type { PredictResponse, ModelName } from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export async function predict(
  vitals: Record<string, number | null>,
  model: ModelName = "physio_only",
): Promise<PredictResponse> {
  const res = await fetch(`${API_BASE}/api/v1/predict?model=${model}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(vitals),
  });
  if (!res.ok) throw new Error(`Prediction failed (${res.status})`);
  return res.json();
}

export async function checkHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`, { cache: "no-store" });
    if (!res.ok) return false;
    const j = await res.json();
    return j.status === "ok";
  } catch {
    return false;
  }
}
