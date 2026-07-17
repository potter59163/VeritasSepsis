export type ModelName = "physio_only" | "obsproc_only" | "combined";

export interface Metrics {
  auroc: number;
  auprc: number;
  brier: number;
  ece: number;
  mce?: number;
  prevalence: number;
  n: number;
  best_f1?: number;
  best_f1_threshold?: number;
}

export interface ReliabilityPoints { prob_pred: number[]; prob_true: number[]; }
export interface RocPoints { fpr: number[]; tpr: number[]; }

export interface CheatModel {
  label: string;
  internal: Metrics;
  external: Metrics;
  auroc_drop_pct: number;
  auprc_drop_pct: number;
  ece_increase: number;
  brier_increase: number;
  process_reliance_ratio: number;
  reliability: { internal: ReliabilityPoints; external: ReliabilityPoints };
  roc: { internal: RocPoints; external: RocPoints };
}

export interface CheatingAi {
  meta: {
    internal: string;
    external: string;
    prediction_horizon_h: number;
    seed: number;
    internal_prevalence: number;
    external_prevalence: number;
  };
  rq4_correlation: number;
  rq4: { model: string; process_reliance_ratio: number; auroc_drop_pct: number }[];
  models: Record<ModelName, CheatModel>;
  baselines: Record<string, Record<string, Metrics>>;
  narrative: Record<string, string>;
}

export interface ShapContribution {
  feature: string;
  value: number | null;
  shap: number;
  group: "physiology" | "observation";
}

export interface InputCheck {
  flagged: boolean;
  distance: number;
  threshold: number;
  top_variable: string | null;
}

export interface PredictResponse {
  model_name: ModelName;
  risk_probability: number;
  lead_time_hours: number;
  shap: {
    base_value: number;
    raw_margin: number;
    contributions: ShapContribution[];
    units: string;
    top_k: number;
  };
  baselines: { qsofa: number; qsofa_flag: boolean; news2: number; news2_risk: string };
  input_check?: InputCheck | null;
  disclaimer: string;
}

export interface DemoCase {
  id: string;
  name: string;
  description: string;
  vitals: Record<string, number>;
}

export interface LeadTimeModel {
  threshold: number;
  n_septic: number;
  n_detected: number;
  detection_rate: number;
  median_lead_h: number;
  mean_lead_h: number;
  pct_ge_6h: number;
  histogram: Record<string, number>;
}

export interface LeadTime {
  dataset: string;
  horizon_h: number;
  n_septic_test: number;
  models: Record<string, Record<string, LeadTimeModel>>;
}

export interface RobustPoint { level: number; auroc: number; auprc: number; }

export interface Robustness {
  model: string;
  n_test_rows: number;
  prevalence: number;
  baseline: { auroc: number; auprc: number };
  corruptions: Record<string, RobustPoint[]>;
}

export interface RealValidationModel {
  internal: Metrics;
  external: Metrics;
  auroc_drop_pct: number;
  process_reliance_ratio: number;
  reliability: { internal: ReliabilityPoints; external: ReliabilityPoints };
  roc: { internal: RocPoints; external: RocPoints };
}

export interface RealValidation {
  meta: {
    internal: string;
    external: string;
    prediction_horizon_h: number;
    seed: number;
    internal_prevalence: number;
    external_prevalence: number;
    n_internal_stays: number;
    n_external_stays: number;
    note: string;
  };
  models: Record<ModelName, RealValidationModel>;
  rq4_correlation: number;
}
