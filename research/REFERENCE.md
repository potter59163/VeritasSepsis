# VeritasSepsis — Engineering Reference (REFERENCE.md)

> Canonical, implementation-ready grounding document for the VeritasSepsis pipeline.
> Single source of truth: exact thresholds, formulas, schema columns, and serving contracts.
> Read this before touching `research/` or `app/`. All constants below are meant to be lifted
> directly into code as configurable parameters.

---

## Table of Contents

1. [Sepsis-3 & SOFA Labeling](#1-sepsis-3--sofa-labeling)
2. [Clinical Baselines: qSOFA & NEWS2](#2-clinical-baselines-qsofa--news2)
3. [Observation-Process Features (Core Thesis)](#3-observation-process-features-core-thesis)
4. [MIMIC-IV / eICU Schema & Demo Access](#4-mimic-iv--eicu-schema--demo-access)
5. [Calibration & Performance Metrics](#5-calibration--performance-metrics)
6. [Serving Architecture & Endpoints](#6-serving-architecture--endpoints)
7. [Citations](#7-citations)

---

## 1. Sepsis-3 & SOFA Labeling

**Definition (Sepsis-3, Singer et al. JAMA 2016):** sepsis = *suspected infection* **PLUS** an acute rise in **SOFA ≥ 2 points** from baseline. Baseline SOFA is assumed **0** (no known prior organ dysfunction) in both reference implementations — log this assumption explicitly. With baseline = 0, the "≥ 2-point increase" reduces to **total SOFA ≥ 2** at the evaluated time.

Two reference implementations are used:

- **(A) MIT-LCP `mimic-code`** (`sepsis3.sql` + `sofa.sql`) — canonical MIMIC-IV labeling. Use as the **sensitivity-check / alternative** label generator.
- **(B) PhysioNet/CinC Challenge 2019** (`t_suspicion`, `t_SOFA`, `t_sepsis`) — closest open reference for **time-of-onset** labeling. Use as the **recommended primary** label generator for the 6-hour-ahead target.

Both agree on SOFA thresholds and on the ≥ 2-point rise; they differ in the suspected-infection mechanics and the SOFA↔suspicion linkage window. **Implement both**; ablation/sensitivity analyses depend on it.

### 1.1 SOFA Score — six organ systems, each scored 0–4 (total 0–24)

SOFA originates from Vincent et al. 1996. Score each system independently 0–4, then sum.

#### Respiration — PaO₂/FiO₂ (mmHg)

| Score | Condition |
|---|---|
| 0 | ≥ 400 |
| 1 | < 400 |
| 2 | < 300 |
| 3 | < 200 **AND** mechanically ventilated |
| 4 | < 100 **AND** mechanically ventilated |

- Scores **3 and 4 are gated on mechanical ventilation / respiratory support**. Without a vent flag you will **overscore** — in MIMIC use the ventilation derived table, in eICU use respiratory-care charting; **if absent, cap respiration at 2**.
- If FiO₂ unavailable, MIT-LCP falls back to **SpO₂/FiO₂**.
- **This project scores S/F only for SpO₂ ≤ 97%** (`config.SF_MAX_VALID_SPO2`); higher readings score 0. The S/F cut-offs (512/357/214/89) only hold below that, and on room air even SpO₂ 100% gives S/F 476 < 512 — without the cap every patient scores 1 respiration point.

#### Coagulation — platelets (×10³/µL)

| Score | Condition |
|---|---|
| 0 | ≥ 150 |
| 1 | < 150 |
| 2 | < 100 |
| 3 | < 50 |
| 4 | < 20 |

#### Liver — bilirubin (mg/dL)

| Score | Condition |
|---|---|
| 0 | < 1.2 |
| 1 | 1.2 – 1.9 |
| 2 | 2.0 – 5.9 |
| 3 | 6.0 – 11.9 |
| 4 | ≥ 12.0 |

#### Cardiovascular — MAP (mmHg) + vasopressors (µg/kg/min, agent given ≥ 1 hour)

**Canonical (Singer/Vincent):**

| Score | Condition |
|---|---|
| 0 | MAP ≥ 70 |
| 1 | MAP < 70 |
| 2 | dopamine < 5 **OR** dobutamine (any dose) |
| 3 | dopamine > 5 **OR** epinephrine ≤ 0.1 **OR** norepinephrine ≤ 0.1 |
| 4 | dopamine > 15 **OR** epinephrine > 0.1 **OR** norepinephrine > 0.1 |

**MIT-LCP `sofa.sql` simplification (used in MIMIC-IV; robust when exact µg/kg/min unreliable):**

| Score | Condition |
|---|---|
| 0 | MAP ≥ 70 |
| 1 | MAP < 70 |
| 2 | dopamine > 0 **OR** dobutamine > 0 (any rate) |
| 3 | dopamine > 5 **OR** epinephrine ≤ 0.1 **OR** norepinephrine ≤ 0.1 |
| 4 | dopamine > 15 **OR** epinephrine > 0.1 **OR** norepinephrine > 0.1 |

> Use the **canonical** version when infusion rates exist; otherwise the **simplification**. eICU vasopressor dosing is sparser than MIMIC — prefer the simplified logic for cross-hospital robustness, and **document which variant you used per dataset** (it affects cross-hospital comparability, a confound directly relevant to RQ3/RQ4).

#### CNS — Glasgow Coma Scale

| Score | Condition |
|---|---|
| 0 | 15 |
| 1 | 13 – 14 |
| 2 | 10 – 12 |
| 3 | 6 – 9 |
| 4 | < 6 |

#### Renal — creatinine (mg/dL) **OR** urine output (mL/day) — take the **worse (higher)** subscore

| Score | Creatinine | Urine output |
|---|---|---|
| 0 | < 1.2 | — |
| 1 | 1.2 – 1.9 | — |
| 2 | 2.0 – 3.4 | — |
| 3 | 3.5 – 4.9 | < 500 mL/24h |
| 4 | ≥ 5.0 | < 200 mL/24h |

> Creatinine in CKD patients inflates renal SOFA. Sepsis-3 uses **absolute** SOFA (not delta-creatinine) — keep it, but be aware.

### 1.2 Suspected Infection

**MIT-LCP `sepsis3.sql`:** a culture + antibiotic pair where:
- if **antibiotic first** → culture must be within **24 h after**;
- if **culture first** → antibiotic must be within **72 h after**.
- `suspected_infection_time` = time of the **earlier** of the two events.

**PhysioNet 2019 (`t_suspicion`):** identical window logic (abx-then-culture ≤ 24 h, culture-then-abx ≤ 72 h), **ADDITIONALLY** requires IV antibiotics administered for **≥ 72 consecutive hours** (or until death/discharge). `t_suspicion` = earlier of the two timestamps.

**⚠️ IMPLEMENTATION DEVIATION (confirmed on real data, not a bug):** this project uses **antibiotic-only** as `suspected_infection_time`, not the culture+antibiotic pairing above. `research/data/check_microlab_coverage.py` confirmed eICU-CRD's `microLab` table covers only **1.46%** of real eICU stays (100% of those rows do match a real stay -- verified it's a source-data sparsity issue, not an extraction bug), vs 69% culture coverage in MIMIC. Requiring the pairing made eICU's septic-stay count statistical noise (<0.1% prevalence) regardless of any SOFA-side fix. Antibiotic-only is applied identically to **both** MIMIC and eICU so the two hospitals stay comparable under one consistent definition. See `research/labeling/sepsis3.py::suspected_infection_hour()`.

### 1.3 Onset Algorithm

**MIT-LCP linkage:** for a SOFA value to count, its window must fall from **48 h BEFORE to 24 h AFTER** `suspected_infection_time`. Onset = earliest qualifying time where SOFA ≥ 2 co-occurs with suspicion in that **[-48h, +24h]** band. (This project keeps the same **[-48h, +24h]** band, just anchored to the antibiotic-only `suspected_infection_time` from §1.2 above -- see `config.SUSPICION_LOOKBACK_H` / `SUSPICION_LOOKAHEAD_H`.)

**PhysioNet 2019:**
- `t_SOFA` = time of a ≥ 2-point increase in total SOFA within a **24-hour** window (baseline 0).
- `t_sepsis = min(t_suspicion, t_SOFA)`, **valid only if** `t_SOFA` occurs no more than **24 h before** or **12 h after** `t_suspicion`:
  ```
  t_suspicion - 24h  ≤  t_SOFA  ≤  t_suspicion + 12h
  ```
  If the constraint fails, the patient is **not labeled septic**.

### 1.4 Prediction Target (fixed 6-hour lead time)

- Predict **at least 6 hours before** `t_sepsis`. The project commits to a **fixed 6-hour** lead time.
- **Label = 1** for the **6 hours immediately before** `t_sepsis`.
- **Drop / censor all rows at and after onset** to avoid leakage.
- Seed all splits; persist them.

### 1.5 Cohort Filters

- Adults **age ≥ 18**, **ICU stays**.
- Compute SOFA **hourly**: carry forward the last observed value within a tolerance window; **default to normal / 0** when never measured (matches MIT-LCP). **This default-to-0 missingness IS the observation-process signal under study — keep missingness flags as separate features; do NOT let imputation erase them.**
- Total SOFA range **0–24**; SOFA ≥ 2 acute rise from baseline 0 is the organ-dysfunction trigger.

### 1.6 Configurable Constants (persist in config; log seed)

```python
ABX_THEN_CULTURE_H   = 24   # antibiotic-first → culture within 24h
CULTURE_THEN_ABX_H   = 72   # culture-first → antibiotic within 72h
ABX_MIN_CONSEC_H     = 72   # PhysioNet 2019: ≥72 consecutive hours of IV abx
SOFA_WINDOW_H        = 24   # window for ≥2-point SOFA rise (t_SOFA)
TSOFA_BEFORE_TSUSP_H = 24   # t_SOFA may precede t_suspicion by ≤24h
TSOFA_AFTER_TSUSP_H  = 12   # t_SOFA may follow t_suspicion by ≤12h
LEAD_TIME_H          = 6    # fixed prediction lead time
SOFA_BASELINE        = 0    # hardcoded baseline assumption (both refs)
```

### 1.7 Implementation Notes & Pitfalls

- Implement SOFA as **six independent pandas functions** returning 0–4, then sum.
- Resample each patient to hourly bins; carry-forward last value within tolerance; default to normal/0 category when absent.
- **Cross-check your SOFA implementation against MIT-LCP `sofa.sql` values on the demo dataset before trusting labels.**
- Make all window parameters configurable constants (above) so ablation/sensitivity analyses are reproducible.
- Implement **both** onset functions: a PhysioNet-2019 `t_sepsis` and the MIT-LCP `[-48h, +24h]` variant.

---

## 2. Clinical Baselines: qSOFA & NEWS2

These are **rule-based comparators** computed server-side from the same vitals as the model, so the comparison is apples-to-apples. The thesis is that the ML model warns **earlier** than these scores.

### 2.1 qSOFA (quick SOFA) — 3 criteria, 1 point each (range 0–3)

| Criterion | Threshold |
|---|---|
| Respiratory rate | ≥ 22 breaths/min |
| Systolic blood pressure | ≤ 100 mmHg |
| Altered mentation | GCS < 15 (any altered mental status) |

- **qSOFA ≥ 2** flags high risk of poor outcome from suspected infection.

```python
def qsofa(rr, sbp, gcs=15):
    score = (rr >= 22) + (sbp <= 100) + (gcs < 15)
    return int(score), bool(score >= 2)   # (score, qsofa_flag)
```

### 2.2 NEWS2 (National Early Warning Score 2)

Aggregate physiological score; each parameter contributes 0–3 points. Compute server-side and report the total + the qSOFA flag alongside the model risk. NEWS2 escalation thresholds: **low (0–4)**, **medium (single param = 3, or total 5–6)**, **high (≥ 7)**. Use the same vitals supplied to `/predict` (respiratory rate, SpO₂, temperature, SBP, heart rate, level of consciousness; supplemental-oxygen flag if available).

> Implementation: compute both scores in the request path from the validated `PatientVitals` payload and return them in `RiskResponse.baselines`. The "model warns earlier" narrative is driven by **lead-time analysis** in the research pipeline (step 5), not by the live endpoint.

---

## 3. Observation-Process Features (Core Thesis)

**The whole project rests on this:** EHR data encodes *how/when/whether a patient was measured*, not just *what the measurement was*. Models that lean on these "observation-process" signals are accurate at one hospital but collapse on transfer because charting culture differs across sites.

### 3.1 Literature Anchors (cite & target these numbers)

- **Agniel, Kohane & Weber 2018 (BMJ k1479)** — foundational. 272 lab tests, 669,452 patients, 2 Boston hospitals:
  - mere **presence of a test order** is associated with survival in **86% (233/272)** of tests, independent of result value;
  - **time interval between consecutive tests** is the single most predictive variable for **36% (76/210)** of tests — more than the actual result value (**27%**);
  - "healthcare process beats patient pathophysiology" in **68% (118/174)** of two-feature head-to-heads;
  - canonical example: a **normal WBC drawn at 4am → 85.4% survival** vs an **abnormally high WBC drawn at 4pm → 91.4% survival** (timing encodes the physician's hidden acuity assessment);
  - authors warn such models "might only be useful at the two hospitals where we conducted our study."
- **Lipton, Kale & Wetzel 2016 (MLHC, arXiv:1606.04130)** — binary missingness indicators improve prediction; "what tests are run can be as predictive as the results themselves."
- **Morrill et al. 2019 (CinC, "Can I get your Signature?")** — **official PhysioNet/CinC 2019 winner (utility 0.360)**; explicitly engineered a measurement-**count** feature with an **8-hour look-back window**, rationale: measurements taken more frequently when doctors are more concerned.
- **Sun et al. 2021 (JMIR Med Inform, PMC8701717)** — informative-missingness (IM) features raised sepsis AUROC **0.889 → 0.907 internally**, BUT in the unseen-hospital setting more sophisticated IM features saw a **larger drop** than simple binary / no-process representations → **direct evidence for RQ4**.
- **Systematic review 2025 (npj Digital Medicine, PMC11973177)** — sepsis median AUROC falls **0.886 / 0.861 (6/12h pre-onset, internal) → 0.783 (external)**; median Utility **0.381 (internal) → −0.164 (external)**.

### 3.2 Cross-Hospital Failure Mechanism (state this in the Trust Dashboard narrative)

- **eICU** = auto-interfaced monitor data, **~5-min median sampling interval**, 200+ hospitals.
- **MIMIC** = nurse-charted, acuity-dependent frequency (every **5–15 min if unstable, hourly if stable**), single hospital (Beth Israel).
- Therefore `measurement_count` and `time_since_last` encode hospital-specific charting culture / staffing / EHR-interface — **not physiology** — and cannot transfer.

### 3.3 Committed Group-B Features (per hourly window, per variable `v`)

The three CLAUDE.md-committed features:

1. **`measurement_count_v`** — number of recorded measurements of `v` in the hour (frequency).
2. **`time_since_last_v`** — minutes since the most recent non-null measurement of `v` (inter-measurement interval / recency; **clip/cap** at e.g. 1440 min for never-measured). *This is the single most predictive variable type in Agniel 2018.*
3. **`missingness_indicator_v`** — `1` if zero measurements of `v` in the hour, else `0` (Lipton 2016 binary indicator).

### 3.4 Extra Group-B Features (strengthen the ablation)

4. **`measurement_count_to_date_v`** — cumulative count since ICU admission (total surveillance intensity).
5. **`rolling_count_window_v`** — count over a multi-hour look-back; **replicate Morrill exactly with an 8-hour window** (expose window size as a config constant).
6. **`lab_ordered_flag_v`** — `1` if a lab was ordered at all this hour (Agniel's "presence of test order").
7. **`total_measurement_burden`** — sum of `measurement_count` across **all** variables this hour (overall charting intensity / nurse-attention proxy).
8. **`inter_measurement_interval_mean_v`** — mean gap (minutes) between consecutive measurements of `v` over the look-back window.

### 3.5 Group-A Features (the "honest" physiology baseline)

Aggregate each vital/lab per hour as **last / mean / max / min ONLY**. **Strictly NO count, NO time-since, NO missingness** derived from these. Vitals: temperature, HR, RR, BP (SBP/DBP/MBP), SpO₂. Labs: WBC, lactate, creatinine, platelet. This keeps the A-only ablation a clean physiology-only baseline.

**No NaN may reach the model either** — XGBoost sends NaN down a learned default branch, which *is* a missingness indicator. A window with no measurement takes the carried-forward value (`features/physiological.py`); hours before a variable's first measurement get the training-set median (`build_features.model_inputs`, used by training and every scoring call). Report the filled share per variable (`phys_imputed_fraction` in each model's meta and in `cross_hospital.json`): a tree can still single out the exact fill value. On the synthetic cohort, with every physiology value shuffled and only the missingness pattern kept, a physiology-only model scored AUROC 0.758 with NaNs and 0.576 with this fill.

### 3.6 The Three Feature Sets (ablation)

| Set | Contents | Expected behavior |
|---|---|---|
| **A only** | physiology | small internal AUROC loss, **stable on eICU** |
| **B only** | observation-process | high internal MIMIC AUROC, **largest cross-hospital drop + worst calibration drift** |
| **A + B** | both | high internal, large external drop (the "cheating" signature) |

### 3.7 SHAP-based RQ Metrics

- Use `shap.TreeExplainer` on the XGBoost **A+B** model.
- Compute fraction of total mean |SHAP| mass attributable to **group-B** features = **process-reliance ratio** = `sum(|SHAP|_B) / sum(|SHAP|_all)`. This answers **RQ2** ("how much does the model rely on observation-process").
- Correlate per-feature-set B-reliance with per-feature-set AUROC drop to answer **RQ4**.

### 3.8 Implementation Notes & Pitfalls

```python
# Compute group-B from RAW event timestamps BEFORE any imputation.
# Canonical long table keyed by (stay_id, hour_index, signal_name).

# (1) measurement_count_v
counts = events.groupby(["stay_id", "hour", "signal_name"]).size()
counts = counts.reindex(full_hourly_grid, fill_value=0)

# (2) time_since_last_v: ffill last real-observation timestamp, subtract window end → minutes
#     sentinel cap (1440 or hours-since-admit) for never-measured; document the choice.

# (3) missingness_indicator_v
missing = (count_col == 0).astype(int)

# (4) cumulative
cum = df.groupby("stay_id")[count_col].cumsum()

# (5) rolling 8h (Morrill); expose window as config constant
roll8 = df.groupby("stay_id")[count_col].rolling(8, min_periods=1).sum().reset_index(level=0, drop=True)
```

- **PITFALL 1 — leakage A↔B:** keep group-A and group-B in **separate dataframes/modules**; assemble feature sets by **explicit column lists** so A-only provably contains zero process features.
- **PITFALL 2 — forward-fill bleed:** group-A last/mean/max/min may forward-fill across empty hours (fine for A), but compute the **missingness indicator from raw counts first** so filled-ness never leaks into it.
- **PITFALL 3 — harmonize units/definitions across MIMIC & eICU before feature engineering, but do NOT "fix" the measurement-frequency distribution difference** — that difference *is the phenomenon*. Plot it as a histogram of `measurement_count` per variable (MIMIC vs eICU) in the Trust Dashboard.
- **PITFALL 4 — eICU periodic (5-min auto) vs aperiodic vitals are stored differently;** counts will be huge and near-constant for auto-charted vitals, making count features less informative there than in MIMIC. **Log this asymmetry; do not normalize it away** — it is the cross-hospital story.
- For the **"Cheating AI" toggle**, drive the UI from **precomputed per-feature-set results** (no patient data in the product, per DUA). Set and log a fixed XGBoost + CV seed.

---

## 4. MIMIC-IV / eICU Schema & Demo Access

### 4.1 Demo Datasets (OPEN ACCESS — no credentialing / CITI required)

| Dataset | Version & URL | Size | Notes |
|---|---|---|---|
| **MIMIC-IV Clinical Database Demo** | v2.2 — https://physionet.org/content/mimic-iv-demo/2.2/ | 100 patients, 26 tables | identical schema to full v2.2; split into `hosp/` + `icu/`; excludes free-text notes |
| **eICU-CRD Demo** | v2.0.1 — https://physionet.org/content/eicu-crd-demo/2.0.1/ | ~2,500+ unit stays, 20 hospitals, 31–34 CSV tables | identical schema to full v2.0; SQLite version also provided |

Both under **Open Data Commons ODbL v1.0**. PhysioNet provides a `wget -r -N -c -np` download recipe per page. Persist raw CSVs under `research/data/mimic_demo/` and `research/data/eicu_demo/`; synthetic mirror under `research/data/synthetic/`. Build a `schema.py`/JSON enumerating `table → columns → dtype` as the single source of truth for generator + extractor.

### 4.2 THE STRUCTURAL DIFFERENCE THAT DRIVES THE RESEARCH QUESTION

- **MIMIC-IV** = real (de-identified, date-shifted) **absolute TIMESTAMPS** (`charttime`, `starttime`, `intime` as datetime). **Single hospital** (Beth Israel) → **train + internal test**.
- **eICU** = integer **OFFSETS = minutes from unit admission** (unit admit = `0`; negative = before ICU admit, positive = after). **Multi-hospital** (`hospitalid`) → **external validation**.

Both the synthetic generator and extraction code must produce/consume two time representations and **normalize both to "hours since ICU admission"** before windowing.

### 4.3 Key MIMIC-IV Tables (`module/table`)

| Table | Purpose | Key columns |
|---|---|---|
| `icu/icustays` | ICU stay anchor | `stay_id`, `intime`, `outtime`, `los` |
| `icu/chartevents` | vitals | `stay_id`, `itemid`→`icu/d_items`, `charttime`, `storetime`, `valuenum` |
| `hosp/labevents` | labs | `itemid`→`hosp/d_labitems`, `charttime`, `storetime`, `valuenum` |
| `hosp/microbiologyevents` | culture timing | `charttime`/`chartdate`, `spec_type_desc`, `org_name` |
| `hosp/prescriptions` | antibiotics | `starttime`, `stoptime` |
| `hosp/emar` | actual drug administration | — |
| `icu/inputevents` | IV meds / vasopressors | `starttime`, `endtime` |
| `hosp/patients` | age | `anchor_age`, `anchor_year` |
| `hosp/admissions` | admission | `admittime` |

**MIMIC vital-sign `itemid` lookups** (`chartevents JOIN d_items ON itemid`):

| Signal | itemid(s) |
|---|---|
| HR | 220045 |
| SBP | 220179 (NBP), 220050 (arterial), 225309 |
| DBP | 220180, 220051, 225310 |
| MBP | 220052, 220181, 225312 |
| RR | 220210, 224690 |
| Temp °F | 223761 |
| Temp °C | 223762 |
| SpO₂ | 220277 |
| Glucose | 225664, 220621, 226537 |

> BP has multiple itemids because cuff (non-invasive) vs arterial line are different sources — and **measurement-source choice is itself process-dependent**. Decide a coalesce/priority order.

**MIMIC labs** (`labevents JOIN d_labitems ON itemid`): `d_labitems` cols = `itemid, label, fluid, category`. Filter by `label` for WBC, Lactate, Creatinine, Platelet Count. **Use the `mimic-code` `labs` concept for canonical itemid lists rather than hardcoding** — labs are identified by `(label, fluid='Blood', category)`, not a single fixed id.

### 4.4 Key eICU Tables

| Table | Purpose | Key columns |
|---|---|---|
| `patient` | stay / cohort | `patientunitstayid` (PK), `hospitalid`, `uniquepid`, `age` (string, `'> 89'`), `unitdischargeoffset`, `hospitaldischargestatus` |
| `vitalPeriodic` | 5-min median **monitor** vitals | `heartrate`, `respiration`, `sao2`, `temperature`, `systemicsystolic/diastolic/mean`, `observationoffset` |
| `vitalAperiodic` | irregular non-invasive cuff BP | `noninvasivesystolic/diastolic/mean`, `observationoffset` |
| `lab` | labs (**no itemid**) | `labname` (free-text picklist), `labresult` (numeric), `labresulttext`, `labresultoffset`, `labtypeid` |
| `microLab` | culture timing | `culturetakenoffset`, `culturesite`, `organism` |
| `medication` | antibiotics | `drugname`, `drugstartoffset`, `drugstopoffset` |
| `infusionDrug` | vasopressor infusions | — |
| `apachePatientResult` | severity baseline | `apachescore`, predicted/actual hospital mortality |

- eICU `lab.labname` matched **case-insensitively** on a synonym dict, e.g. `'WBC x 1000'`, `'lactate'`, `'creatinine'`, `'platelets'`, `'glucose'`, `'HCO3'`, `'total bilirubin'`. `labtypeid`: 1=chem, 2=drug, 3=heme, 4=misc, 5=non-mapped, 6=sensitive, 7=ABG.
- `vitalPeriodic` = regular 5-min median monitor data; `vitalAperiodic` = irregular non-invasive cuff — **the aperiodic table is exactly where observation-process signal lives in eICU**.
- `apachePatientResult.apachescore` is a severity **sanity-check / baseline**, NOT a substitute for time-resolved SOFA.

### 4.5 Observation-Process vs Physiological Columns

| Family | Source columns |
|---|---|
| **Observation-process** (the "cheating" signal) | the **WHEN** columns: `charttime` (MIMIC) / `observationoffset` + `labresultoffset` (eICU) → count per hour, inter-measurement gap, missingness flag |
| **Physiological** | the **WHAT** columns: `valuenum` (MIMIC) / `heartrate`, `labresult`, etc. (eICU) |

Both families come from the **same rows** — WHEN columns vs WHAT columns.

### 4.6 Time Models & Conversions

```python
# MIMIC: absolute datetimes anchored on icustays.intime
hours_since_icu_admit = (charttime - intime).dt.total_seconds() / 3600.0
# keep BOTH charttime AND storetime → entry-lag (storetime - charttime) is a process signal

# eICU: integer minutes from unit admit (NO unitadmitoffset column; admit = offset 0)
hours_since_icu_admit = observationoffset / 60.0
# negative offsets = pre-ICU; filter offset >= 0 for in-ICU windows
```

### 4.7 Suspected-Infection Source Mapping

- **MIMIC:** antibiotic start time from `prescriptions.starttime` (or `emar` for actual admin) where `drugname` matches an antibiotic list.
- **eICU:** `medication.drugstartoffset` where `drugname` matches an antibiotic list.
- Both extractors still emit `culture` events (`microbiologyevents`/`microLab`) into `events.csv` for context/diagnostics, but `suspected_infection_hour()` (§1.2) no longer requires pairing with one -- confirmed via `research/data/check_microlab_coverage.py` that eICU's `microLab` coverage (~1.5% of stays) would have made cross-hospital validation statistically meaningless if the pairing were kept.

### 4.8 Age Parsing (filter adults ≥ 18)

- **MIMIC:** `patients.anchor_age` (capped at >89 → set to 91) + `admissions.admittime`; `age_at_admit = anchor_age + (year(admittime) - anchor_year)`.
- **eICU:** `patient.age` is a **string** with literal `'> 89'` for elderly — parse to int and decide a cap (e.g. 90) before numeric use.

### 4.9 Canonical Intermediate Format (source-agnostic)

Both real extraction and the synthetic generator target a single **"long event"** format so downstream feature code is source-agnostic:

```
(stay_id, source['mimic'|'eicu'], hospital_id, hours_since_icu_admit: float,
 signal_name: str,  value: float,  measured_flag: 1)
```

Then resample per `(stay_id, signal_name)` into 1-hour bins. Physiological features = last/mean/max/min of `value`. Observation-process features = count / interval / missingness derived **only from the timestamp/offset column + measured flag** — never from `value` — so sets A / B / A+B ablate cleanly.

### 4.10 Synthetic Generator Requirements

Emit **two schemas** mirroring the real tables:

- **MIMIC-flavor:** keyed by `subject_id`/`hadm_id`/`stay_id`, **datetime** `charttime` + `itemid` + `valuenum`, **long format** (one row per measurement so frequency/missingness are emergent).
- **eICU-flavor:** keyed by `patientunitstayid` + `hospitalid`, **integer** `observationoffset`/`labresultoffset`, **wide** vital columns (`vitalPeriodic`) + **long** `labname`/`labresult` (`lab`).

**Inject the deliberate inter-hospital difference in MEASUREMENT FREQUENCY (process), not in physiology** — e.g. sicker-looking patients measured more often, with correlation strength varying by `hospital_id`, while keeping the physiology→sepsis relationship identical across sources. This reproduces the real finding that process features overfit one hospital's charting culture and collapse on transfer — exactly what RQ4 / the "cheating AI" toggle must demonstrate.

### 4.11 Extraction Pitfalls

- **MIMIC `chartevents` is huge (300M+ rows) in the full DB** (demo is tiny): write chunked/dtyped reads (`pd.read_csv(..., chunksize=, parse_dates=)`) so code scales to real data.
- Temperature comes in **°F (223761)** and **°C (223762)** — normalize to °C.
- Same concept has several itemids (BP source) — coalesce with a priority order.
- eICU `vitalPeriodic` is **unvalidated monitor data** with noise/zeros — **clip to physiologic ranges**.
- FiO₂ is charted in **mixed units** (MIMIC 223835 mostly %, some fractions; eICU `apacheApsVar.fio2` %, `-1` = not recorded). `extract_common.fio2_fraction()` applies mimic-code's rule per reading, before hourly bucketing: (0.2, 1] = fraction, [20, 100] = %, (1, 20) = an O₂ flow typed into the wrong field → dropped.
- eICU `medication` keeps **cancelled orders** — drop `drugordercancelled = 'Yes'` before treating a drug start as a suspected-infection event.
- Split train/test on the **patient** (MIMIC `subject_id`, eICU `uniquepid`), not the stay — patients have repeat ICU stays.
- MIMIC has **no hospital id** (single site); eICU `hospitalid` (+ `wardid`/`unittype`) identifies the 20 demo hospitals — use it to treat eICU as external and to measure per-hospital variance in process distributions.

> **DUA hard rule:** real patient data is processed **on local credentialed machines only**; never paste real rows into any LLM API. Build on demo/synthetic first.

---

## 5. Calibration & Performance Metrics

All reproducible with `sklearn` + `numpy`. **Pin the sklearn version** in `requirements.txt` and state it in the dashboard (the binary Brier scale changed across versions).

### 5.1 Brier Score

Mean squared error between predicted probability and outcome — a **proper scoring rule** capturing calibration AND discrimination:

```
BS = (1/N) Σ (p_i - y_i)^2
```

```python
from sklearn.metrics import brier_score_loss
brier_score_loss(y_true, y_proba, pos_label=1)
# sklearn >= 1.7: binary default scale_by_half='auto' → range [0,1]
# pass scale_by_half=False for classic [0,2] textbook value
```

> Under heavy class imbalance Brier is **dominated by the majority (non-sepsis) class** and looks deceptively small for every model. **Report it, never rely on it alone** — pair with ECE and the reliability diagram, and **report deltas (eICU − MIMIC), not absolutes.**

### 5.2 ECE (Expected Calibration Error) & MCE

```
ECE = Σ_{m=1..M} (|B_m|/N) · |acc(B_m) - conf(B_m)|
MCE = max_{m} |acc(B_m) - conf(B_m)|       # worst single bin
```

For a **binary risk score**: `acc(B_m)` = observed **positive fraction** in the bin (NOT argmax-correctness — that's the multiclass top-label convention); `conf(B_m)` = mean predicted prob in the bin. This is exactly what `calibration_curve` returns.

- **Binning:** `strategy='uniform'` (equal-width) is the default/most-reported but, with rare positives, piles mass into the lowest bins and leaves high-confidence bins empty/noisy. **`strategy='quantile'` (equal-mass) has lower bias — recommended for imbalanced sepsis data.** Report which you used + the bin count.
- Typical **M = 10** (10–15). ECE is sensitive to M — **fix M and strategy identically across MIMIC and eICU** or the cross-hospital comparison is invalid.
- **MCE** matters clinically: one badly-calibrated high-risk bin can drive dangerous decisions even when average ECE looks fine.

### 5.3 Reliability Diagram

```python
from sklearn.calibration import calibration_curve, CalibrationDisplay
prob_true, prob_pred = calibration_curve(y_true, y_prob, n_bins=10, strategy='quantile')
# x = prob_pred (mean predicted prob), y = prob_true (observed positive fraction)
# perfect calibration = 45° diagonal y = x
# BELOW diagonal = over-confident (predicts higher risk than reality;
#                  common after moving to a lower-prevalence hospital)
# ABOVE diagonal = under-confident
CalibrationDisplay.from_predictions(y_true, y_prob)   # auto-draws curve + diagonal
```

For the **Cross-Hospital Trust Dashboard**, draw MIMIC and eICU curves on the **same axes against the diagonal** — overlay a histogram of predicted probabilities for bin populations. This visual **is** the trust story.

### 5.4 AUROC vs AUPRC (always report both)

```python
from sklearn.metrics import roc_auc_score, average_precision_score
roc_auc_score(y_true, y_prob)            # AUROC: ranking quality, prevalence-INVARIANT
average_precision_score(y_true, y_prob)  # AUPRC: minority-class quality, baseline = prevalence
```

- AUROC is inflated under low sepsis prevalence (huge true-negative pool makes FPR tiny). **AUPRC ignores true negatives** → far more sensitive on the minority class.
- **AUPRC baseline = positive prevalence**, so AUPRC is **NOT directly comparable across MIMIC and eICU** when their sepsis rates differ. **Always print each site's prevalence next to its AUPRC** (or report AUPRC − baseline / normalized PR gain) so a drop isn't misread as failure when it's just a lower base rate.
- AUROC answers "did ranking survive?"; AUPRC answers "is it still useful here?"; calibration metrics capture the absolute-probability damage neither AUC sees.

### 5.5 Why Discrimination ≠ Calibration (the dashboard narrative)

A model can have excellent AUROC yet be badly miscalibrated: **AUROC depends only on ranking** (invariant to any monotonic score transform); **calibration depends on absolute probability values** matching observed event rates. Crossing hospitals, ranking can survive while absolute probabilities drift. The dominant mechanism is **prevalence / label shift** (sepsis base rate differs between MIMIC-IV and eICU's 200+ hospitals): a model trained at higher prevalence **systematically over-predicts** at a lower-prevalence site → AUROC barely moves, calibration **intercept goes negative**, ECE/Brier blow up.

> Empirical backbone: a MIMIC-IV → eICU ICU-mortality external-validation study showed near-ideal internal calibration (slope ~0.98, intercept ~0.00) but external **intercept ~ −0.68** driven by prevalence-driven label shift — **invisible to AUROC**. This compounds with the observation-process story (recording-habit features shift on top of prevalence).

### 5.6 Recalibration (report the gap BEFORE fixing it)

```python
# Recalibrate an ALREADY-fit model on a held-out TARGET-hospital set (sklearn >= 1.6)
from sklearn.calibration import CalibratedClassifierCV
from sklearn.frozen import FrozenEstimator
recal = CalibratedClassifierCV(FrozenEstimator(xgb_model), method="sigmoid")  # Platt
recal.fit(X_eicu_calib, y_eicu_calib)          # MUST be DISJOINT from training data
p_recal = recal.predict_proba(X_eicu_test)[:, 1]
```

- `method='sigmoid'` = **Platt scaling** (logistic `a·score + b`; robust, works with a few hundred samples; its fitted **intercept directly corrects prevalence shift** → ideal for imbalanced data).
- `method='isotonic'` = non-parametric monotonic; more flexible but **overfits below ~1000 calibration samples**.
- Use `FrozenEstimator` — the old `cv='prefit'` is **deprecated**.
- **Calibration set must be DISJOINT from training.** For honest cross-hospital reporting: **show eICU metrics BEFORE recalibration (the real generalization gap = the research finding for RQ3/RQ4)**, optionally AFTER (deployment remedy) side by side. **Do NOT recalibrate before reporting the external gap.**

### 5.7 Drop-in Module (`research/validate/calibration.py`)

```python
import numpy as np
from sklearn.metrics import brier_score_loss, roc_auc_score, average_precision_score
from sklearn.calibration import calibration_curve
import matplotlib.pyplot as plt

def expected_calibration_error(y_true, y_prob, n_bins=10, strategy="uniform"):
    """ECE & MCE for a binary risk score. strategy: 'uniform' (equal-width) or 'quantile' (equal-mass)."""
    y_true = np.asarray(y_true); y_prob = np.asarray(y_prob); n = len(y_prob)
    if strategy == "quantile":
        edges = np.unique(np.quantile(y_prob, np.linspace(0, 1, n_bins + 1)))
    else:
        edges = np.linspace(0.0, 1.0, n_bins + 1)
    bin_ids = np.digitize(y_prob, edges[1:-1], right=False)  # interior edges; 1.0→last bin
    ece, mce, rows = 0.0, 0.0, []
    for b in range(len(edges) - 1):
        m = bin_ids == b
        if not m.any():
            continue
        conf = y_prob[m].mean()   # mean predicted prob
        acc  = y_true[m].mean()   # observed positive fraction
        gap  = abs(acc - conf); w = m.sum() / n
        ece += w * gap; mce = max(mce, gap)
        rows.append((b, int(m.sum()), conf, acc, gap))
    return {"ece": ece, "mce": mce, "bins": rows}

def calibration_report(y_true, y_prob, label="", n_bins=10, strategy="uniform"):
    cal = expected_calibration_error(y_true, y_prob, n_bins, strategy)
    return {
        "label": label,
        "prevalence": float(np.mean(y_true)),
        "auroc": roc_auc_score(y_true, y_prob),
        "auprc": average_precision_score(y_true, y_prob),  # baseline == prevalence
        "brier": brier_score_loss(y_true, y_prob),         # sklearn>=1.7: [0,1]
        "ece": cal["ece"], "mce": cal["mce"],
    }

def plot_reliability(curves, n_bins=10, strategy="uniform"):
    """curves = {label: (y_true, y_prob)}; overlays MIMIC vs eICU on one diagonal."""
    fig, ax = plt.subplots(figsize=(5, 5))
    ax.plot([0, 1], [0, 1], "k--", label="perfect calibration")
    for label, (yt, yp) in curves.items():
        pt, pp = calibration_curve(yt, yp, n_bins=n_bins, strategy=strategy)
        ax.plot(pp, pt, marker="o", label=label)
    ax.set_xlabel("Mean predicted probability"); ax.set_ylabel("Observed fraction positive")
    ax.legend(); ax.set_aspect("equal"); return fig
```

### 5.8 Metric Pitfalls

- `np.digitize` bins on interior edges so `1.0`→last bin, `0.0`→first; with `strategy='quantile'`, `np.unique` collapsing duplicate edges → **fewer than n_bins bins is correct, not a bug**.
- For the **"Cheating AI" demo:** compute `calibration_report` for **[A only], [B only], [A+B]** on **both** MIMIC (internal) and eICU (external). Headline numbers = **Δ = ece_eicu − ece_mimic** and the **AUROC drop**. Expect A+B / B-only to show large external ECE+Brier blowup with small AUROC change (the cheating signature); A-only stays stable.
- Keep `n_bins` and `strategy` **identical** across hospitals and feature sets — persist in config, log seed.
- Report Brier and ECE as **deltas**, not absolutes (absolute Brier is tiny under imbalance).
- **Don't train with class weights (`scale_pos_weight`) when you report calibration.** Re-weighting positives by neg/pos scales the predicted odds by roughly that factor — on a toy task shaped like the real data (≈9.5% positives, AUROC 0.905), ECE was 0.169 with `scale_pos_weight` and 0.020 without, at the same AUROC. `train/train_xgboost.py` trains unweighted.

---

## 6. Serving Architecture & Endpoints

**Clean research/product separation (CLAUDE.md rule 4):** `research/` is the ONLY place models train; it emits `artifacts/` (model `.json` + `.meta.json`) and `results/` (dashboard JSONs), which the backend consumes **read-only**. No patient data on the wire.

### 6.1 Backend Tree

```
app/backend/
  main.py                 # FastAPI + lifespan
  schemas.py              # Pydantic v2 models
  loaders.py              # load_all(): reads research/artifacts/*.json + *.meta.json + research/results/*.json
  routers/
    predict.py
    dashboard.py
    cheating_ai.py
```

### 6.2 Model Persistence — `save_model()`, NEVER pickle

Use XGBoost's native `save_model()` to `.json` (or `.ubj` binary-JSON for smaller/faster). XGBoost docs: pickle is **"not a stable serialization format and doesn't work on different Python versions nor XGBoost versions"** and is insecure.

```python
# research pipeline — one file per model
clf = XGBClassifier(...); clf.fit(X, y)
clf.save_model("artifacts/combined.json")   # also physio_only.json, obsproc_only.json
```

**Caveat:** `save_model` on `XGBClassifier` persists the **booster** but drops some sklearn-side state (`best_iteration`, `n_classes_`, learned attributes). Mitigation → a **sidecar metadata JSON per model**:

```json
{
  "feature_names": ["...exact training column order..."],
  "n_features": 0,
  "positive_class_index": 1,
  "xgboost_version": "...", "python_version": "...",
  "trained_at": "...", "git_sha": "...",
  "internal_auroc": 0.0, "internal_auprc": 0.0,
  "imputation_values": { "feature": 0.0 },
  "best_iteration": 0,
  "units": "logit"
}
```

At load time reconstruct via `XGBClassifier().load_model(...)` and **always re-impose feature order from the sidecar** so columns never silently drift between train and serve:

```python
df = pd.DataFrame([payload])[meta["feature_names"]]
```

### 6.3 SHAP at Startup (once per model), Reused Per Request

**Cardinal rule:** instantiate `shap.TreeExplainer` **ONCE at startup** (in the lifespan handler) and reuse it. Construction is the expensive part; `.shap_values()` on one row is sub-ms to low-ms. **Never construct it per request — that is the latency killer.**

```python
booster = clf.get_booster()
explainer = shap.TreeExplainer(booster)          # store on app.state.explainers[name]

# per request:
sv  = explainer.shap_values(X_row)               # 1D, len = n_features
base = float(explainer.expected_value)           # use [1] if array → positive class
contributions = sorted(
    [{"feature": f, "value": float(X_row[i]), "shap": float(sv[i])} for i, f in enumerate(features)],
    key=lambda c: abs(c["shap"]), reverse=True)
# additivity sanity check: base + sum(shap) ≈ model raw output
```

> The additive guarantee `base_value + Σshap = model output` lets the frontend draw a waterfall/force chart with zero extra math (running cumulative sums). Return contributions sorted by `|shap|` desc; optionally top-k + an "other" bucket.

### 6.4 FastAPI Lifespan (modern; replaces `@app.on_event`)

```python
from contextlib import asynccontextmanager
from pathlib import Path
import json
from fastapi import FastAPI

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.models, app.state.explainers, app.state.meta = load_all()   # 3 models + 3 explainers
    app.state.dashboards = {f.stem: json.load(open(f)) for f in Path("results").glob("*.json")}
    yield

app = FastAPI(lifespan=lifespan)   # access via request.app.state.* in routers
```

```python
# loaders.load_all() pseudo:
for name in ["physio_only", "obsproc_only", "combined"]:
    clf  = XGBClassifier(); clf.load_model(f"artifacts/{name}.json")
    meta = json.load(open(f"artifacts/{name}.meta.json"))
    explainer = shap.TreeExplainer(clf.get_booster())
    # store all three in dicts keyed by name on app.state
```

### 6.5 CORS

```python
from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "https://<your-vercel-app>.vercel.app"],
    allow_methods=["*"], allow_headers=["*"],
)
# Do NOT use allow_origins=['*'] with allow_credentials=True.
# Keep allow_credentials False unless you actually use cookies.
```

### 6.6 Pydantic v2 Models

```python
# PatientVitals (in): temperature, heart_rate, resp_rate, sbp, dbp, spo2,
#   wbc, lactate, creatinine, platelet  → Optional[float] with Field(ge=..., le=...) bounds
#   + json_schema_extra example.
# RiskResponse (out):
#   risk_probability: float
#   lead_time_hours: int = 6
#   model_version: str
#   shap: ShapPayload = { base_value: float, predicted: float,
#                         contributions: [{feature, value, shap}], top_k: 8,
#                         units: 'logit' | 'probability' }
#   baselines: { qsofa: int, news2: int, qsofa_flag: bool }
#   disclaimer: str   # decision-support, not diagnosis
```

### 6.7 Endpoints

| Method & path | Purpose | Source |
|---|---|---|
| `POST /api/v1/predict?model=combined` | live single-patient risk + SHAP + qSOFA/NEWS2 comparison | live model |
| `GET /api/v1/dashboard/cross-hospital` | `{auroc/auprc internal vs external per feature_set, drop_pct}` | precomputed JSON |
| `GET /api/v1/dashboard/calibration?cohort=eicu` | reliability points `{prob_pred[], prob_true[], brier, ece}` | precomputed JSON |
| `GET /api/v1/cheating-ai?mode=observation\|physiological&hospital=mimic\|eicu` | metrics for the toggle (instant UI flip) | precomputed JSON |
| `GET /health` | asserts all 3 models + explainers loaded (Railway/Render readiness) | — |

**Cheating-AI toggle data** — precompute a single `results/cheating_ai.json` so toggling is a pure client-side lookup:

```json
{
  "physiological":      { "mimic": {"auroc": 0, "auprc": 0, "brier": 0}, "eicu": {"auroc": 0, "auprc": 0, "brier": 0} },
  "observation_process":{ "mimic": {"auroc": 0, "auprc": 0, "brier": 0}, "eicu": {"auroc": 0, "auprc": 0, "brier": 0} }
}
```

The dramatic story = the observation model's **eICU AUROC collapses** while physiological stays stable. Dashboards are served from **pre-computed result JSONs written by the pipeline (steps 5/6/7), NOT by running models live** — keeps patient data off the API and makes the demo deterministic/reproducible (commit the result JSONs, log seeds).

### 6.8 Request Path for `/predict`

1. Validate `PatientVitals` (Pydantic v2 coerces + bounds-checks).
2. **Impute missing features the same way the pipeline did** — store imputation medians in the sidecar to avoid train/serve skew (**#1 silent-bug source**).
3. Build a 1-row DataFrame **reordered to `meta['feature_names']`**.
4. `proba = clf.predict_proba(df)[0, 1]`.
5. `sv = explainer.shap_values(df)[0]` — for binary `XGBClassifier`, handle **both** list-of-2 and single-array returns; `expected_value` may be scalar or len-2 → pick positive class.
6. Compute **qSOFA** (`RR≥22, SBP≤100, altered mentation`) and **NEWS2** server-side from the same vitals.
7. Return everything in one `RiskResponse` — frontend does no ML.

### 6.9 Frontend Charting

- Install **`@nivo/core @nivo/bar @nivo/line`** (D3-under-the-hood SVG, polished, responsive). Avoid Plotly (heavy/generic) and Chart.js (generic) for hero visuals.
  - **SHAP waterfall** = `@nivo/bar` horizontal diverging (red = pushes risk up, blue = down) + custom layer for cumulative baseline.
  - **ROC** = `@nivo/line` + dashed `y=x` reference series.
  - **Calibration/reliability** = `@nivo/line` (`prob_pred` vs `prob_true`) + diagonal reference.
- **`visx`** (`@visx/shape`, `@visx/scale`, `@visx/axis`, ~15KB) only for bespoke pieces — true SHAP **force** layout, annotated lead-time arrows.
- **Every chart component needs `'use client'`** at the top in the Next.js App Router.
- Consistent color semantics across SHAP + dashboards: **red = risk-increasing, blue = risk-decreasing**.
- A thin `lib/api.ts` fetch wrapper; predict page POSTs vitals and renders the nivo waterfall from `response.shap`; trust + cheating-AI pages GET precomputed JSON (can be statically fetched at build time if results are fixed).

### 6.10 Serving Pitfalls

1. **SHAP units:** for `binary:logistic`, `expected_value` and `shap_values` are in **raw margin (log-odds)** space, not probability. Set the response `units` field explicitly. Either keep the waterfall in **logit space** (additivity exact: `base + Σshap = logit`) **or** sigmoid-convert only the final point for display while keeping bar magnitudes in logit. **Mixing the two breaks additivity** and confuses clinicians.
2. **Column-order drift:** always reindex to sidecar `feature_names` — XGBoost predicts on wrong-ordered columns and returns garbage silently.
3. **Never recreate `TreeExplainer` per request.**
4. Persist Brier + ECE from the pipeline; don't recompute on the API.
5. `/health` must assert all 3 models + explainers loaded.
6. Include a **`disclaimer`** field in the response (decision-support, not diagnosis) to honor the responsible-AI positioning.
7. Keep `allow_credentials` false unless cookies are actually used.

---

## 7. Citations

**Sepsis-3 & SOFA**
- Singer M, et al. The Third International Consensus Definitions for Sepsis and Septic Shock (Sepsis-3). *JAMA.* 2016. https://pubmed.ncbi.nlm.nih.gov/26903338/
- MIT-LCP `mimic-iv` concepts — `sepsis3.sql`. https://github.com/MIT-LCP/mimic-iv/blob/master/concepts/sepsis/sepsis3.sql
- MIT-LCP `mimic-iv` concepts — `sofa.sql`. https://github.com/MIT-LCP/mimic-iv/blob/master/concepts/score/sofa.sql
- Reyna MA, et al. Early Prediction of Sepsis from Clinical Data: PhysioNet/CinC Challenge 2019. *Crit Care Med.* 2020. https://pmc.ncbi.nlm.nih.gov/articles/PMC6964870/
- PhysioNet/CinC Challenge 2019 (label timing, 6h window). https://physionet.org/content/challenge-2019/1.0.0/
- Vincent JL, et al. SOFA score development. 1996 / Critical Care 2019 review. https://link.springer.com/article/10.1186/s13054-019-2663-7

**Observation-Process Features**
- Agniel D, Kohane IS, Weber GM. Biases in EHR data due to processes within the healthcare system. *BMJ.* 2018;361:k1479. https://doi.org/10.1136/bmj.k1479 (OA: https://pmc.ncbi.nlm.nih.gov/articles/PMC5925441/)
- Lipton ZC, Kale DC, Wetzel R. Modeling Missing Data in Clinical Time Series with RNNs. MLHC 2016. arXiv:1606.04130. https://arxiv.org/abs/1606.04130
- Morrill J, Kormilitzin A, et al. The Signature-Based Model for Early Detection of Sepsis (PhysioNet/CinC 2019 winner). *Computing in Cardiology* 2019;46. https://doi.org/10.22489/CinC.2019.014 (PDF: https://physionet.org/files/challenge-2019/1.0.0/papers/CinC2019-014.pdf)
- Sun C, et al. On Missingness Features in ML Models for Critical Care. *JMIR Med Inform.* 2021. https://pmc.ncbi.nlm.nih.gov/articles/PMC8701717/
- Systematic review: validation/performance of sepsis real-time prediction models. *npj Digital Medicine* 2025. https://pmc.ncbi.nlm.nih.gov/articles/PMC11973177/

**MIMIC-IV / eICU Schema & Demo**
- MIMIC-IV Clinical Database Demo v2.2. https://physionet.org/content/mimic-iv-demo/2.2/
- eICU-CRD Demo v2.0.1. https://physionet.org/content/eicu-crd-demo/2.0.1/
- MIMIC-IV `chartevents` docs. https://mimic.mit.edu/docs/IV/modules/icu/chartevents.html
- MIMIC-IV `labevents` docs. https://mimic.mit.edu/docs/IV/modules/hosp/labevents.html
- MIMIC-IV `microbiologyevents` docs. https://mimic.mit.edu/docs/IV/modules/hosp/microbiologyevents.html
- MIMIC-IV `prescriptions` docs. https://mimic.mit.edu/docs/IV/modules/hosp/prescriptions.html
- MIMIC-IV `patients` docs. https://mimic.mit.edu/docs/IV/modules/hosp/patients.html
- MIMIC-IV `icustays` docs. https://mimic.mit.edu/docs/IV/modules/icu/icustays.html
- mimic-code `vitalsign` concept SQL (canonical vital itemids). https://github.com/MIT-LCP/mimic-code/blob/main/mimic-iv/concepts/measurement/vitalsign.sql
- eICU `patient` docs. https://eicu.mit.edu/eicutables/patient/
- eICU `vitalPeriodic` docs. https://eicu.mit.edu/eicutables/vitalperiodic/
- eICU `vitalAperiodic` docs. https://eicu.mit.edu/eicutables/vitalaperiodic/
- eICU `lab` docs. https://eicu.mit.edu/eicutables/lab/
- eICU `microLab` docs. https://eicu.mit.edu/eicutables/microlab/
- eICU `medication` docs. https://eicu.mit.edu/eicutables/medication/
- eICU `apachePatientResult` docs. https://eicu.mit.edu/eicutables/apachepatientresult/

**Calibration & Performance Metrics**
- scikit-learn `brier_score_loss`. https://scikit-learn.org/stable/modules/generated/sklearn.metrics.brier_score_loss.html
- scikit-learn `calibration_curve`. https://scikit-learn.org/stable/modules/generated/sklearn.calibration.calibration_curve.html
- scikit-learn `CalibratedClassifierCV`. https://scikit-learn.org/stable/modules/generated/sklearn.calibration.CalibratedClassifierCV.html
- A comprehensive review of classifier probability calibration metrics. arXiv:2504.18278. https://arxiv.org/pdf/2504.18278
- Understanding Model Calibration (ICLR 2025 Blogposts). arXiv:2501.19047. https://iclr-blogposts.github.io/2025/blog/calibration/
- Calibration Drift Under Cross-Institutional Deployment: MIMIC-IV vs eICU (medRxiv). https://www.medrxiv.org/content/10.64898/2026.05.03.26352335v1.full
- Effects of data drift on ML models in clinical sepsis prediction. PMC9196120. https://pmc.ncbi.nlm.nih.gov/articles/PMC9196120/
- A Closer Look at AUROC and AUPRC under Class Imbalance. arXiv:2401.06091. https://arxiv.org/html/2401.06091v1
- Imbalanced Data? Use AUPRC Instead (TDS). https://towardsdatascience.com/imbalanced-data-stop-using-roc-auc-and-use-auprc-instead-46af4910a494/
- The Complete Guide to Platt Scaling. https://www.blog.trainindata.com/complete-guide-to-platt-scaling/

**Serving Architecture**
- XGBoost — Introduction to Model IO (save_model vs pickle). https://xgboost.readthedocs.io/en/stable/tutorials/saving_model.html
- Save XGBoost Model To JSON with scikit-learn. https://xgboosting.com/save-xgboost-model-to-json-with-scikit-learn/
- XGBoost `save_model()` reference. https://xgboosting.com/xgboost-save-model-with-save_model/
- SHAP `TreeExplainer` docs. https://shap.readthedocs.io/en/latest/generated/shap.TreeExplainer.html
- TreeExplainer overview (DeepWiki). https://deepwiki.com/shap/shap/3.1-treeexplainer
- SHAP waterfall plot docs. https://shap.readthedocs.io/en/latest/example_notebooks/api_examples/plots/waterfall.html
- SHAP `force` plot docs. https://shap.readthedocs.io/en/latest/generated/shap.plots.force.html
- FastAPI — Lifespan Events. https://fastapi.tiangolo.com/advanced/events/
- Loading Models into FastAPI Applications (apxml). https://apxml.com/courses/fastapi-ml-deployment/chapter-3-integrating-ml-models/loading-models-fastapi
- FastAPI Best Practices: Production-Ready Patterns for 2025. https://orchestrator.dev/blog/2025-1-30-fastapi-production-patterns/
- Best React chart libraries in 2026 (LogRocket). https://blog.logrocket.com/best-react-chart-libraries-2026/
- nivo — GitHub. https://github.com/plouc/nivo
- nivo Bar chart docs. https://nivo.rocks/bar/
- 8 Top React Chart Libraries 2026 (Querio). https://querio.ai/articles/top-react-chart-libraries-data-visualization
