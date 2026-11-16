"""Draws the report's chapter-4 figure from the aggregate results file.

    python report/build/figures.py <real_validation.json> <out.png>

Reads only the reliability-curve points (10 bins per model and dataset) that
research/export_real_results.py writes. No patient rows are involved.
"""
import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib import font_manager  # noqa: E402

# TH Sarabun New, wherever this machine keeps it (macOS user fonts, Windows system or per-user fonts)
FONT_CANDIDATES = [
    Path.home() / "Library" / "Fonts" / "THSarabunNew.ttf",
    Path("/Library/Fonts/THSarabunNew.ttf"),
    Path("C:/Windows/Fonts/THSarabunNew.ttf"),
    Path.home() / "AppData" / "Local" / "Microsoft" / "Windows" / "Fonts" / "THSarabunNew.ttf",
]
FONT = next((p for p in FONT_CANDIDATES if p.exists()), None)
MODELS = [("physio_only", "ค่าทางสรีรวิทยา", "#1f4e79"),
          ("obsproc_only", "ลักษณะเชิงกระบวนการสังเกต", "#c55a11"),
          ("combined", "ทั้งสองกลุ่มร่วมกัน", "#548235")]
PANELS = [("internal", "ก. MIMIC-IV (ทดสอบภายใน)"), ("external", "ข. eICU (ทดสอบข้ามโรงพยาบาล)")]


def main(src: str, out: str) -> None:
    res = json.loads(Path(src).read_text())
    if FONT:
        font_manager.fontManager.addfont(str(FONT))
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=str(FONT)).get_name()
    else:  # no TH Sarabun New: fall back to a Thai-capable Windows/macOS system font
        print("figures.py: TH Sarabun New not found, using a system Thai font")
        plt.rcParams["font.family"] = ["Leelawadee UI", "Tahoma", "Thonburi", "sans-serif"]
    plt.rcParams["font.size"] = 16

    fig, axes = plt.subplots(1, 2, figsize=(10, 4.8), sharey=True)
    for ax, (role, title) in zip(axes, PANELS):
        ax.plot([0, 1], [0, 1], ls="--", color="grey", lw=1, label="ปรับเทียบสมบูรณ์")
        for key, label, colour in MODELS:
            rel = res["models"][key]["reliability"][role]
            ax.plot(rel["prob_pred"], rel["prob_true"], marker="o", ms=4, lw=1.6, color=colour, label=label)
        ax.set_title(title)
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 1)
        ax.set_aspect("equal")
        ax.set_xlabel("ความน่าจะเป็นที่โมเดลทำนาย")
        ax.grid(alpha=0.3)
    axes[0].set_ylabel("สัดส่วนที่เกิดภาวะจริง")
    axes[1].legend(loc="upper left", fontsize=14, frameon=False)
    fig.tight_layout()
    fig.savefig(out, dpi=200)
    print(f"wrote {out}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
