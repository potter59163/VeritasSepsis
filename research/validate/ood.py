"""
Out-of-distribution (OOD) input guard — a responsible-AI safety layer.

A model can only be trusted on patients that look like the ones it was trained
on. This fits a Mahalanobis-distance detector on the training physiology so the
product can warn "this input is unlike anything the model has seen — interpret
with caution" instead of confidently scoring nonsense.

Operates in the 12-dim physiological space (one 'last' value per variable), so a
single-snapshot prediction maps in directly. Stored as plain JSON (mean, inverse
covariance, threshold) — no pickle, so the backend applies it standalone.

Purely additive: reads the training feature matrix, writes ood.json. Fitted only
on the TRAINING stays (the held-out test stays never touch it).
"""
from __future__ import annotations

import json
import shutil

import numpy as np

from research import config as C
from research.features.build_features import build_feature_matrix

# The guard must warn on data-entry errors / physiologically-impossible input
# combinations, NOT on genuinely sick patients (who legitimately sit far from the
# mostly-healthy mean and must still be scored). So the threshold sits ABOVE the
# whole training envelope: flag only inputs more extreme than anything observed in
# training, with a margin. On this demo the sickest real patient reaches d^2~130
# while an impossible combo blows past 10,000 — a clean, wide separation.
ENVELOPE_MARGIN = 1.25


def run() -> dict:
    split = json.loads((C.ARTIFACTS_DIR / "split.json").read_text())
    test_stays = set(split["internal_test_stays"])
    df = build_feature_matrix(C.INTERNAL_DATASET)
    train = df[~df["stay_id"].isin(test_stays)]

    variables = list(C.PHYSIO_VARS)                       # 12 vitals+labs
    cols = [f"phys__{v}__last" for v in variables]
    X = train[cols].to_numpy(dtype=float)
    median = np.nanmedian(X, axis=0)
    Xi = np.where(np.isnan(X), median, X)                 # impute like the model does

    mean = Xi.mean(axis=0)
    cov = np.cov(Xi, rowvar=False)
    cov_inv = np.linalg.pinv(cov)                         # robust to near-singular cov
    dx = Xi - mean
    d2 = np.einsum("ij,jk,ik->i", dx, cov_inv, dx)        # Mahalanobis^2 per row
    d2_max = float(d2.max())
    threshold = d2_max * ENVELOPE_MARGIN

    out = {
        "variables": variables,
        "mean": mean.tolist(),
        "median": median.tolist(),
        "cov_inv": cov_inv.tolist(),
        "threshold": threshold,
        "envelope_margin": ENVELOPE_MARGIN,
        "train_max_d2": d2_max,
        "train_flag_rate": float((d2 > threshold).mean()),
        "n_train_rows": int(len(Xi)),
    }
    (C.OUTPUTS_DIR / "ood.json").write_text(json.dumps(out, indent=2))
    C.APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy(C.OUTPUTS_DIR / "ood.json", C.APP_DATA_DIR / "ood.json")
    print(f"[ood] fitted on {len(Xi)} train rows, train max d^2={d2_max:.1f}, "
          f"threshold={threshold:.1f}, train flag rate={out['train_flag_rate']:.1%}")
    print(f"[ood] wrote {C.OUTPUTS_DIR / 'ood.json'} + {C.APP_DATA_DIR / 'ood.json'}")
    return out


if __name__ == "__main__":
    run()
