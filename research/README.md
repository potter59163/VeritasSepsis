# VeritasSepsis — Research Pipeline

The ML half of VeritasSepsis. Turns ICU time-series into a defensible answer to:
*does a sepsis model rely on real physiology, or on the hospital's measurement habits?*

Read [`REFERENCE.md`](REFERENCE.md) first — it is the cited grounding document
(Sepsis-3 thresholds, NEWS2 tables, calibration formulas, MIMIC/eICU schema).

## Run it

```bash
python -m pip install -r requirements.txt
python -m research.run_pipeline          # generate → label → train → validate → SHAP → export (~20s)
```

Everything is seeded (`config.SEED = 42`) and reproducible.

## Pipeline stages (modules map 1:1 to CLAUDE.md §3)

| Stage | Module | What it does |
|---|---|---|
| Data | `data/synthetic_generator.py` | Two ICU cohorts mirroring MIMIC/eICU. Deliberately bakes in observation-process bias: sicker patients are measured more often, and the *strength* of that pattern varies by hospital (strong+uniform in MIMIC, weak+varied in eICU). Physiology deterioration is identical across hospitals. |
| Labeling | `labeling/sepsis3.py` | SOFA (6 organ systems), suspected infection (24h/72h windows), Sepsis-3 onset. Real-data path; validated against the synthetic ground truth. |
| Features | `features/` | Group **A** physiology (`phys__var__{last,mean,max,min}`) and group **B** observation-process (`obs__var__{count,interval,missing}`), kept in separate modules so the A/B/A+B ablation is leak-free. Group A never reaches a model with NaN: window gaps take the last value, hours before a first measurement the training median (`build_features.model_inputs`). |
| Baselines | `baselines/clinical_scores.py` | qSOFA and full NEWS2 — the rule-based comparators (RQ1). |
| Train | `train/train_xgboost.py` | One XGBoost per feature set on MIMIC, group-split by `patient_id` (all of a patient's stays on one side). Saves `.json` weights + sidecar meta (feature order, medians, metrics, versions, seed). |
| Validate | `validate/` | Internal (MIMIC) vs external (eICU) AUROC/AUPRC + calibration (Brier/ECE/MCE), reliability & ROC points. |
| SHAP | `shap_analysis/shap_explain.py` | Process-reliance ratio `Σ\|SHAP\|_obs / Σ\|SHAP\|_all` (RQ2) and its correlation with the cross-hospital drop (RQ4). |
| Export | `export_product.py` | Aggregate results + model weights → `app/backend/data/` (and frontend mirror). **No patient rows cross this line.** |

## Headline result (synthetic data, seed 42)

```
feature set    AUROC int  AUROC ext   drop%   ECE int  ECE ext
physio_only        0.980     0.952     2.8%    0.007    0.003     <- honest, travels
obsproc_only       0.987     0.717    27.3%    0.017    0.027     <- best at home, collapses
combined           0.997     0.933     6.4%    0.001    0.011     <- deployed reality, pays a tax
qSOFA / NEWS2      0.77 / 0.90  (rule-based baselines, RQ1)
RQ4: corr(process_reliance, auroc_drop) = +0.95
```

These are from the shipped product build, trained with `scale_pos_weight` —
since removed, so calibration measures the cross-hospital shift rather than
the class weighting. A fresh `run_pipeline` moves these AUROCs by less than
0.01 and these ECEs by less than 0.02.

## Swapping in real data

The pipeline consumes one canonical intermediate (`stays.csv`, `hourly.csv`,
`events.csv`). Point `research/data/generated/` at extractions from real,
credentialed MIMIC-IV / eICU (processed **locally only** — DUA) with the same
columns and every downstream stage runs unchanged. `stays.csv` carries a
`patient_id` (MIMIC `subject_id`, eICU `uniquepid`) so no patient's stays land
on both sides of the train/test split; extractions made before it existed fall
back to `stay_id` with a warning — re-run the extractors.

## Caveats (stated honestly)

- The synthetic generator's ground-truth `onset_hour` is assigned, then physiology ramps before it; the Sepsis-3 labeler recomputes onset from SOFA, so the two differ by a few hours and some synthetic "non-septic" patients legitimately meet SOFA≥2 + suspicion. The labeler is validated by **recall of septic stays (1.0)**, not by exact onset agreement.
- Internal AUROCs are high because synthetic physiology is cleaner than reality; the *relative* cross-hospital behaviour (the research finding) is what matters and is robust.
