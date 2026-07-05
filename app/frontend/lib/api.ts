import type { PredictResponse, ModelName } from "./types";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export type FieldError = { field: string; message: string };

/** Thrown when the backend rejects the request with a 422 (Pydantic
 *  validation error), e.g. an out-of-range vital/lab value. Distinct from
 *  a plain Error so callers can tell "bad input" apart from "server down". */
export class ValidationError extends Error {
  fields: FieldError[];
  constructor(fields: FieldError[]) {
    super(`Validation failed: ${fields.map((f) => f.field).join(", ")}`);
    this.name = "ValidationError";
    this.fields = fields;
  }
}

export async function predict(
  vitals: Record<string, number | null>,
  model: ModelName = "physio_only",
): Promise<PredictResponse> {
  const res = await fetch(`${API_BASE}/api/v1/predict?model=${model}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(vitals),
  });
  if (!res.ok) {
    if (res.status === 422) {
      try {
        const body = await res.json();
        const detail = Array.isArray(body?.detail) ? body.detail : [];
        const fields: FieldError[] = detail.map((d: { loc?: unknown[]; msg?: string }) => ({
          field: Array.isArray(d.loc) ? String(d.loc[d.loc.length - 1]) : "unknown",
          message: d.msg ?? "Invalid value",
        }));
        if (fields.length > 0) throw new ValidationError(fields);
      } catch (e) {
        if (e instanceof ValidationError) throw e;
        // fall through to generic error if body wasn't parseable
      }
    }
    throw new Error(`Prediction failed (${res.status})`);
  }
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
