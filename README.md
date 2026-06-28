<div align="center">

# VeritasSepsis

### Proof of trust for medical AI

**An explainable sepsis early-warning platform that predicts onset 6 hours ahead — and proves whether the model can be trusted when it moves to a new hospital.**

`Sepsis-3` · `XGBoost` · `SHAP` · `Cross-hospital calibration` · `FastAPI` · `Next.js`
TICTA 2026

</div>

---

## The one idea

Most sepsis models report a single number: accuracy at one hospital. VeritasSepsis asks the question that decides whether such a model is safe to deploy:

> **Is the model reading the *patient* — or just reading the *chart*?**

When a patient deteriorates, clinicians measure them more often. A model can quietly learn that *measurement frequency* predicts sepsis — an artefact of one hospital's **observation process**, not the patient's physiology. It looks brilliant at home and **collapses when moved to another hospital** with different charting habits.

VeritasSepsis makes this visible, measurable, and impossible to ignore:

| | What it shows |
|---|---|
| **Page 1 — Predict** | 6-hour sepsis risk + full SHAP explanation + comparison vs qSOFA / NEWS2 |
| **Page 2 — Cross-Hospital Trust** | MIMIC-IV vs eICU: AUROC, AUPRC and calibration side by side under distribution shift |
| **Page 3 — The Cheating AI** | one toggle: *reads the patient* vs *reads the chart* — watch the eICU score collapse live |

### The result (synthetic demonstration data)

| Model | AUROC MIMIC | AUROC eICU | Drop | Process reliance |
|---|---|---|---|---|
| **Physiology only** (honest) | 0.980 | 0.952 | **−2.8%** | 0% |
| **Observation-process** (cheat) | 0.987 | 0.717 | **−27.3%** | 100% |
| **Combined A+B** (deployed reality) | 0.997 | 0.933 | −6.4% | 44% |

> **RQ4:** correlation between a model's reliance on the observation process and its cross-hospital AUROC drop = **+0.95**. The more it cheats, the harder it falls.

---

## Repository layout

```
TICTA/
├── CLAUDE.md                 # project brief / "brain"
├── research/                 # ── ML pipeline (the science) ──
│   ├── REFERENCE.md          #   grounding doc: Sepsis-3, NEWS2, calibration, schema (cited)
│   ├── config.py             #   every threshold & seed in one place
│   ├── data/                 #   synthetic ICU cohort generator (MIMIC/eICU mirror)
│   ├── labeling/             #   Sepsis-3: SOFA, suspected infection, onset
│   ├── features/             #   group A (physiology) / group B (observation-process)
│   ├── baselines/            #   qSOFA, NEWS2
│   ├── train/                #   XGBoost × 3 feature sets
│   ├── validate/             #   cross-hospital metrics + calibration
│   ├── shap_analysis/        #   process-reliance ratio (RQ2/RQ4)
│   ├── export_product.py     #   aggregate results → product (no patient rows)
│   └── run_pipeline.py       #   one command, end to end
└── app/
    ├── backend/              # ── FastAPI: serve prediction + SHAP + dashboards ──
    └── frontend/             # ── Next.js: 3 pages + the killer demo ──
```

**Research / product separation is strict** (CLAUDE.md rule 4): only aggregate numbers and model weights cross from `research/` into `app/`. No patient row ever touches the API, the frontend, or any LLM.

---

## Quick start

### 1 · Research pipeline (generates everything the product needs)

```bash
cd TICTA
python -m pip install -r research/requirements.txt
python -m research.run_pipeline           # ~20s: generate → label → train → validate → SHAP → export
```

This writes models + aggregate result JSONs into `app/backend/data/` (and mirrors dashboards into `app/frontend/data/`).

### 2 · Backend

```bash
python -m pip install -r app/backend/requirements.txt
python -m app.backend.precompute_demos     # bundle demo predictions for offline demo
uvicorn app.backend.main:app --reload --port 8000
# docs at http://localhost:8000/docs
```

### 3 · Frontend

```bash
cd app/frontend
npm install
cp .env.local.example .env.local           # points at http://localhost:8000
npm run dev                                 # http://localhost:3000
```

> Pages 2 and 3 use bundled result JSONs, so the dashboards and the killer demo work even with the backend offline. Page 1's live predictor needs the backend (it falls back to bundled demo cases otherwise).

---

## Data & ethics

- Built and demoed entirely on **synthetic** ICU data that mirrors the MIMIC-IV / eICU schema — safe to run anywhere, including cloud and LLM-assisted development.
- Real MIMIC-IV / eICU (via PhysioNet credentialing) is processed **locally only**; the pipeline reads the same canonical tables, so swapping `research/data/generated/` for real extractions needs no logic change.
- **Decision support, not a diagnosis.** Every prediction ships with a SHAP explanation and a disclaimer.

See [`research/REFERENCE.md`](research/REFERENCE.md) for the full clinical and technical grounding with citations.
