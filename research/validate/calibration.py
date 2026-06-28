"""
Calibration & performance metrics (research/REFERENCE.md §5).

Why this module is central to VeritasSepsis: a model can keep a high AUROC across
hospitals (ranking survives) yet become badly *miscalibrated* (absolute
probabilities drift) under prevalence shift. The cross-hospital ECE/Brier blow-up
— especially for the observation-process model — is the trust story we surface.

All numbers reproducible with sklearn + numpy. Pin sklearn in requirements.txt
(the binary Brier scale changed across versions).
"""
from __future__ import annotations

import numpy as np
from sklearn.metrics import (
    brier_score_loss, roc_auc_score, average_precision_score,
)
from sklearn.calibration import calibration_curve


def expected_calibration_error(y_true, y_prob, n_bins: int = 10, strategy: str = "quantile"):
    """ECE & MCE for a binary risk score.

    acc(bin) = observed positive fraction; conf(bin) = mean predicted prob.
    strategy: 'uniform' (equal-width) or 'quantile' (equal-mass; lower bias on
    imbalanced data — recommended for sepsis).
    """
    y_true = np.asarray(y_true, dtype=float)
    y_prob = np.asarray(y_prob, dtype=float)
    n = len(y_prob)
    if n == 0:
        return {"ece": float("nan"), "mce": float("nan"), "bins": []}

    if strategy == "quantile":
        edges = np.unique(np.quantile(y_prob, np.linspace(0, 1, n_bins + 1)))
    else:
        edges = np.linspace(0.0, 1.0, n_bins + 1)
    bin_ids = np.digitize(y_prob, edges[1:-1], right=False)

    ece, mce, rows = 0.0, 0.0, []
    for b in range(len(edges) - 1):
        m = bin_ids == b
        if not m.any():
            continue
        conf = float(y_prob[m].mean())
        acc = float(y_true[m].mean())
        gap = abs(acc - conf)
        w = m.sum() / n
        ece += w * gap
        mce = max(mce, gap)
        rows.append({"bin": int(b), "n": int(m.sum()), "conf": conf, "acc": acc, "gap": gap})
    return {"ece": float(ece), "mce": float(mce), "bins": rows}


def calibration_report(y_true, y_prob, label: str = "", n_bins: int = 10,
                       strategy: str = "quantile") -> dict:
    """One-stop discrimination + calibration summary for a prediction set."""
    y_true = np.asarray(y_true)
    y_prob = np.asarray(y_prob)
    cal = expected_calibration_error(y_true, y_prob, n_bins, strategy)
    # AUROC/AUPRC undefined if only one class present
    single_class = len(np.unique(y_true)) < 2
    return {
        "label": label,
        "n": int(len(y_true)),
        "prevalence": float(np.mean(y_true)),
        "auroc": float("nan") if single_class else float(roc_auc_score(y_true, y_prob)),
        "auprc": float("nan") if single_class else float(average_precision_score(y_true, y_prob)),
        "brier": float(brier_score_loss(y_true, y_prob)),
        "ece": cal["ece"],
        "mce": cal["mce"],
    }


def reliability_points(y_true, y_prob, n_bins: int = 10, strategy: str = "quantile") -> dict:
    """Reliability-diagram points for the frontend (prob_pred vs prob_true)."""
    y_true = np.asarray(y_true)
    y_prob = np.asarray(y_prob)
    if len(np.unique(y_true)) < 2:
        return {"prob_pred": [], "prob_true": []}
    prob_true, prob_pred = calibration_curve(y_true, y_prob, n_bins=n_bins, strategy=strategy)
    return {"prob_pred": [float(x) for x in prob_pred],
            "prob_true": [float(x) for x in prob_true]}


def roc_points(y_true, y_prob, max_points: int = 100) -> dict:
    """Down-sampled ROC curve points for the frontend."""
    from sklearn.metrics import roc_curve
    y_true = np.asarray(y_true)
    if len(np.unique(y_true)) < 2:
        return {"fpr": [], "tpr": []}
    fpr, tpr, _ = roc_curve(y_true, y_prob)
    if len(fpr) > max_points:
        idx = np.linspace(0, len(fpr) - 1, max_points).astype(int)
        fpr, tpr = fpr[idx], tpr[idx]
    return {"fpr": [float(x) for x in fpr], "tpr": [float(x) for x in tpr]}
