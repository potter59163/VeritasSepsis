"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Lang = "en" | "th";

/* ─────────────────────────────────────────────────────────────
   Dictionary. Keys are flat dot-strings. {placeholders} are filled
   by t(key, { placeholder: value }). Technical tokens (AUROC, MIMIC,
   eICU, numbers) are intentionally left untranslated in both.
   Icons are rendered separately via <Icon> in JSX; copy here stays
   plain text, no emoji.
   ───────────────────────────────────────────────────────────── */
const en: Record<string, string> = {
  "nav.tagline": "Sepsis risk, made simple",
  "nav.home": "Check risk",
  "nav.features": "How it works",

  "footer.left": "VeritasSepsis · TICTA 2026 · Decision support, not a diagnosis.",
  "footer.right": "Built on synthetic demo data. No real patient records.",

  // ── Home = the predictor ──
  "home.eyebrow": "Free, takes 30 seconds",
  "home.title": "Know sepsis risk 6 hours early.",
  "home.sub": "Pop in a patient's vitals and labs, tap one button, and get a risk score with the reasons behind it, right next to the qSOFA and NEWS2 scores doctors already use.",
  "home.chip1": "6h early warning",
  "home.chip2": "Every answer explained",
  "home.chip3": "Checked across 200+ hospitals",
  "home.teaser.title": "Curious how we're sure it's trustworthy?",
  "home.teaser.body": "We built something most AI teams never show you: a live demo of an AI cheating, and proof our model doesn't.",
  "home.teaser.cta": "See how it works",

  "predict.step1": "1. Pick a patient",
  "predict.step1.note": "Illustrative example cases for this demo — not real patient data.",
  "predict.step2": "2. Check the numbers",
  "predict.vitals": "Vital signs",
  "predict.labs": "Lab results",
  "predict.required": "required",
  "predict.optional": "optional",
  "predict.missing": "Please fill in the required fields marked with a red dot before checking.",
  "predict.invalid": "Please check the highlighted value(s), they're outside the expected range.",
  "predict.button": "Check sepsis risk",
  "predict.scoring": "Thinking…",
  "predict.status.checking": "connecting…",
  "predict.status.online": "model is live",
  "predict.status.offline": "offline, demo mode",
  "predict.risk": "Risk score",
  "predict.risk.tip": "The chance sepsis starts within 6 hours.",
  "predict.source.live": "Computed live by the model",
  "predict.source.live.tip": "This score was just computed by the trained XGBoost model on the backend from the inputs you sent.",
  "predict.source.precomputed": "Saved example result",
  "predict.source.precomputed.tip": "A result the model computed earlier for this example case, bundled so the page loads instantly. Edit any value and press Check to run the live model.",
  "predict.gauge.sub": "6-hour risk",
  "predict.why": "Why this score?",
  "predict.why.body": "<r>Red</r> bars push risk up, <v>green</v> bars pull it down. Nothing hidden: this is exactly what the model looked at.",
  "predict.vs": "Compared to bedside scores",
  "predict.vs.agree": "Good news: the model ({pct}%) and qSOFA agree, this patient needs attention.",
  "predict.vs.miss": "qSOFA only scores {q}/3 (not alarmed) but the model already flags {pct}% risk. That gap is the early warning bedside scores miss.",
  "predict.alarm": "would flag",
  "predict.noalarm": "all clear",
  "predict.empty.t": "No result yet.",
  "predict.empty.b": "Pick an example above, then tap Check.",
  "predict.offline.bundled": "The model server is napping, showing a saved example instead. Start the server for live results on your own numbers.",
  "predict.offline.custom": "Live checking needs the model server, and it's offline right now. Try an example below, or start the server and try again.",
  "predict.disclaimer": "Decision support only, not a diagnosis. Trained on synthetic data for demonstration.",
  "predict.ood": "Unusual input combination",
  "predict.ood.body": "These values are physiologically inconsistent — more extreme than anything in the model's training data. Re-check the entries (especially {var}) before trusting this score.",
  "predict.ood.inputs": "the values",
  "predict.band.high": "High risk",
  "predict.band.watch": "Keep watch",
  "predict.band.low": "Low risk",
  "case.deteriorating.name": "Getting worse",
  "case.deteriorating.desc": "Fast heartbeat, fever, low blood pressure, rising lactate: a textbook build-up to sepsis.",
  "case.stable.name": "Doing fine",
  "case.stable.desc": "Normal vitals and labs across the board. Should read as low risk.",
  "case.occult.name": "Hard to tell",
  "case.occult.desc": "Only mild, easy-to-miss changes: the tricky case where an early warning matters most.",
  "case.chronic.name": "Chronic kidney issue",
  "case.chronic.desc": "Creatinine's been high for a while, but everything else is stable, so it shouldn't set off alarms.",
  "f.heart_rate": "Heart rate", "f.resp_rate": "Breathing rate", "f.temperature": "Temperature",
  "f.sbp": "Systolic BP", "f.dbp": "Diastolic BP", "f.map": "Mean art. pressure", "f.spo2": "SpO₂",
  "f.gcs": "GCS", "f.fio2": "FiO₂", "f.wbc": "WBC", "f.lactate": "Lactate",
  "f.creatinine": "Creatinine", "f.platelet": "Platelets", "f.bilirubin": "Bilirubin",

  // ── Features page (how it works: trust dashboard + cheating AI, merged) ──
  "feat.hero.eyebrow": "How it works",
  "feat.hero.title": "The part every other AI skips.",
  "feat.hero.sub": "Most medical AI shows you an accuracy number and hopes you don't ask more. We show you exactly how we tested ours, and let you catch it cheating, live.",

  "feat.how.title": "How we built it",
  "feat.how.s1.t": "Split what the AI sees",
  "feat.how.s1.b": "Group A is real physiology: vitals, labs. Group B is how the patient was measured: how often, how recently, whether at all.",
  "feat.how.s2.t": "Train three versions",
  "feat.how.s2.b": "One reads only physiology, one reads only measurement habits, one reads both, all on the same hospital's data.",
  "feat.how.s3.t": "Move to a new hospital",
  "feat.how.s3.b": "Test all three on 200+ hospitals they've never seen, and watch what happens to their accuracy.",
  "feat.how.s4.b": "We measure exactly how much each model leans on measurement habits, and connect that to how hard it falls.",
  "feat.how.s4.t": "Trace the cause",

  "feat.lead.kicker": "Early warning",
  "feat.lead.title": "How much warning do you actually get?",
  "feat.lead.lede": "The target is a fixed <b>6-hour-ahead</b> label. But on held-out MIMIC septic patients, the physiology model's risk crosses the watch threshold a median of 6 hours before onset — and for many, much earlier.",
  "feat.lead.hours": "hours",
  "feat.lead.h": "h",
  "feat.lead.median": "Median warning before onset",
  "feat.lead.mean": "Average",
  "feat.lead.detect": "Septic patients caught",
  "feat.lead.early6": "Flagged ≥6h early",
  "feat.lead.hist.title": "When the first alert fires",
  "feat.lead.hist.tip": "For each septic patient in the held-out test set, the hours between the model's first watch-level alert and actual Sepsis-3 onset.",
  "feat.lead.hist.x": "hours before onset →",
  "feat.lead.hist.legend": "6h or earlier",
  "feat.lead.note": "Internal MIMIC test set, watch-level threshold, physiology-only model. Synthetic data — see the honest note below.",

  "feat.trust.kicker": "Proof: cross-hospital trust",
  "feat.trust.title": "Does it survive the move?",
  "feat.trust.lede": "Every model here trained on <v>MIMIC-IV</v> (one hospital) and got tested on <r>eICU</r> (200+ hospitals it never saw). The gap between the two is the part a single-hospital demo can't show you.",
  "feat.trust.model": "Model",
  "feat.trust.selectPhysio": "Reads physiology",
  "feat.trust.selectObs": "Reads measuring habits",
  "feat.trust.selectCombined": "Reads both",
  "feat.trust.internal": "Home hospital",
  "feat.trust.external": "New hospital",
  "feat.trust.horizon.v": "{h}h early warning",
  "feat.trust.prev": "{ds}: {p} of patients",
  "feat.trust.prevNote": "eICU has fewer sepsis cases overall, and that alone can trip up an overconfident model.",
  "feat.trust.howread": "Each card reads <v>home hospital</v> to <r>new hospital</r>. Tap the little question mark for a plain-English explainer.",
  "feat.trust.roc": "Accuracy: ROC curve",
  "feat.trust.calib": "Honesty: calibration",
  "feat.trust.calib.body": "Right on the dashed line means the model's confidence matches reality. A curve that dips below it means the model is over-promising at the new hospital.",
  "feat.trust.table": "All three, side by side",
  "feat.trust.col.model": "Model",
  "feat.trust.col.auroc": "Accuracy home to new",
  "feat.trust.col.drop": "drop",
  "feat.trust.col.f1": "F1 home to new",
  "feat.trust.col.ece": "Honesty home to new",
  "feat.trust.col.reliance": "leans on measuring",
  "feat.chart.roc.x": "FALSE ALARMS →",
  "feat.chart.roc.y": "↑ CAUGHT IN TIME",
  "feat.chart.calib.x": "PREDICTED RISK →",
  "feat.chart.calib.y": "↑ ACTUALLY HAPPENED",
  "feat.chart.rq4.x": "LEANS ON MEASURING →",
  "feat.chart.rq4.y": "↑ ACCURACY LOST",
  "feat.legend.home": "home hospital",
  "feat.legend.new": "new hospital",
  "feat.legend.perfect": "perfect line",

  "feat.real.kicker": "Real-data validation",
  "feat.real.title": "Confirmed on real, credentialed clinical data",
  "feat.real.lede": "The pattern above is real, but on synthetic data. We re-ran the exact same pipeline on real, deidentified PhysioNet MIMIC-IV and eICU data under credentialed access — <b>at population scale</b>, not a small pilot.",
  "feat.real.stays": "ICU stays",
  "feat.real.corr": "Correlation between process-reliance and AUROC drop across the three models: r = {r} — same direction as the synthetic result. (Only 3 model-level points — read this as directionally consistent, not a statistically powerful correlation on its own.)",
  "feat.real.caveat.title": "Read this before citing these numbers",
  "feat.real.caveat.body": "AUROC is the reliable comparison metric here — eICU's real sepsis rate (1.9% of rows) runs about 4x lower than MIMIC's (8.3%), which structurally pulls AUPRC down for every model regardless of quality (AUPRC's own baseline scales with prevalence), so it needs reading alongside prevalence, never alone. The AUROC-drop ranking above (physiology most stable, observation-process least) is the trustworthy finding, and F1 tells the same story. Rule-based qSOFA/NEWS2 land right around chance (AUROC ≈ 0.50) on this real-data task — not a bug: these are point-of-care severity scores, never designed to forecast deterioration 6 hours ahead.",

  "feat.cheat.kicker": "Try it yourself",
  "feat.cheat.title.a": "Catch the AI",
  "feat.cheat.title.cheat": "cheating",
  "feat.cheat.lede": "Same task, same training hospital. One switch decides what the model is allowed to look at: <v>the patient's body</v>, or <r>the hospital's measuring habits</r>. Then we send both to a hospital neither has ever seen.",
  "feat.cheat.hint": "Tap a side to switch what the AI sees.",
  "feat.cheat.switch.patient": "Reads the patient",
  "feat.cheat.switch.patient.sub": "physiology only",
  "feat.cheat.switch.chart": "Reads the chart",
  "feat.cheat.switch.chart.sub": "measuring habits",
  "feat.cheat.now.chart": "Now watching: the AI that reads the chart.",
  "feat.cheat.now.patient": "Now watching: the AI that reads the patient.",
  "feat.cheat.home": "Home hospital",
  "feat.cheat.home.sub": "trained here",
  "feat.cheat.unseen": "Brand-new hospital",
  "feat.cheat.unseen.sub": "200+ hospitals, never seen",
  "feat.cheat.collapsed": "crashed −{drop}%",
  "feat.cheat.coinflip": "Barely better than flipping a coin, on the patients it's actually supposed to help.",
  "feat.cheat.verdict.bad": "Verdict: don't trust this one on a new hospital",
  "feat.cheat.verdict.good": "Verdict: holds up across hospitals",
  "feat.cheat.verdict.bad.body": "Amazing at home, falls apart elsewhere. It learned this hospital's habits, not what sepsis actually looks like.",
  "feat.cheat.verdict.good.body": "Keeps its word at a hospital it's never seen. It learned the patient, not the paperwork.",
  "feat.cheat.drop.label": "accuracy lost at the new hospital",
  "feat.cheat.reliance.title": "How much is it cheating?",
  "feat.cheat.reliance.body": "Share of the model's decision that comes from measuring habits instead of real physiology.",
  "feat.cheat.reliance.meter": "based on measuring habits",
  "feat.cheat.reliance.left": "reads the patient",
  "feat.cheat.reliance.right": "reads the chart",
  "feat.cheat.ece.label": "Honesty shift",
  "feat.cheat.best.label": "Best-looking at home?",
  "feat.cheat.best.yes": "Yes, and that's the trap.",
  "feat.cheat.best.no": "No, modest but honest.",
  "feat.cheat.looks.cheat": "What the cheater looks at",
  "feat.cheat.looks.honest": "What the honest model looks at",
  "feat.cheat.looks.body.cheat": "Top signals, ranked. All about measuring, none about the patient.",
  "feat.cheat.looks.body.honest": "Top signals, ranked. All real physiology.",
  "feat.cheat.tag.process": "measuring",
  "feat.cheat.tag.physiology": "physiology",
  "feat.cheat.rq4.title": "Why it happens",
  "feat.cheat.rq4.body": "Across all three models: the more one leans on measuring habits, the harder it falls in a new hospital. The relationship is almost a straight line.",
  "feat.cheat.rq4.corr": "correlation r = {r}",

  "feat.robust.kicker": "Robustness",
  "feat.robust.title": "Does it hold up when the data is messy?",
  "feat.robust.lede": "Real charts have gaps, noisy instruments and typos. We corrupted the held-out test set three ways and re-scored at rising intensity — the model <b>bends, it doesn't snap</b>.",
  "feat.robust.missing.t": "Missing values",
  "feat.robust.missing.x": "% of entries blanked out",
  "feat.robust.noise.t": "Instrument noise",
  "feat.robust.noise.x": "× each value's normal spread",
  "feat.robust.error.t": "Data-entry errors",
  "feat.robust.error.x": "% of entries mis-keyed",
  "feat.robust.yaxis": "still accurate (AUROC)",
  "feat.robust.note": "Held-out MIMIC test set, physiology-only model, seeded. Even with half the data missing, AUROC stays ~0.90. Synthetic data — see the honest note below.",
  "feat.note.title": "One honest note",
  "feat.note.body": "The cross-hospital and SHAP numbers above are confirmed on real, credentialed MIMIC-IV and eICU data, not just synthetic — see the real-data validation section. The early-warning and robustness charts on this page are still synthetic while we extend the same pipeline to them: real method, real cross-hospital result, two charts still pending real data.",
  "feat.cta": "Try the risk checker",

  "model.physio": "Physiology",
  "model.obs": "Measuring habits",
  "model.combined": "Both combined",

  // ── glossary (tooltips) ──
  "g.auroc": "How well the model ranks a soon-to-be-sick patient above a healthy one. 1.0 is perfect, 0.5 is a coin flip.",
  "g.auprc": "Like accuracy, but focused on the rare sepsis cases. Drops when a hospital just has fewer cases, so always check the prevalence next to it.",
  "g.ece": "How honest the percentages are. If it says '30% risk,' do 30% of those patients really get sepsis? Lower is better.",
  "g.brier": "One number blending accuracy and honesty together. Lower is better.",
  "g.reliance": "How much of the decision comes from measuring habits (how often or recently tested) instead of the patient's real condition.",
  "g.shap": "A breakdown of why this specific prediction came out this way: what pushed the risk up or down, and by how much.",
  "g.drop": "How much accuracy is lost moving the model from its home hospital to a brand-new one.",
  "g.qsofa": "A fast 3-point bedside check for sepsis risk. Needs 2+ points to flag, so it often misses early or subtle cases.",
  "g.news2": "A standard early-warning score from vital signs. Higher means sicker; 7+ is high risk.",

  // ── backend toast ──
  "be.connecting.t": "Waking up the model…",
  "be.connecting.b": "Just a moment while we check the live model.",
  "be.offline.t": "Model server's asleep",
  "be.offline.b": "Examples and demos still work from saved results. Live checking needs the server running.",
  "be.offline.startwith": "start it with",
  "be.retry": "Try again",
  "be.dismiss": "Got it",
  "be.online.t": "Connected",
  "be.online.b": "Live checking is ready.",
};

const th: Record<string, string> = {
  "nav.tagline": "เช็กความเสี่ยง sepsis ง่าย ๆ",
  "nav.home": "เช็กความเสี่ยง",
  "nav.features": "รู้จักเรา",

  "footer.left": "VeritasSepsis · TICTA 2026 · เครื่องมือช่วยตัดสินใจ ไม่ใช่การวินิจฉัย",
  "footer.right": "ใช้ข้อมูลสาธิตสังเคราะห์ ไม่มีข้อมูลผู้ป่วยจริง",

  // ── หน้าแรก = ตัวเช็กความเสี่ยง ──
  "home.eyebrow": "ฟรี ใช้เวลาแค่ 30 วินาที",
  "home.title": "รู้ความเสี่ยง sepsis ก่อนใคร 6 ชั่วโมง",
  "home.sub": "กรอกสัญญาณชีพและผลแล็บของคนไข้ กดปุ่มเดียว แล้วรับคะแนนความเสี่ยงพร้อมเหตุผล เทียบข้าง ๆ กับคะแนน qSOFA และ NEWS2 ที่หมอใช้อยู่แล้ว",
  "home.chip1": "เตือนล่วงหน้า 6 ชม.",
  "home.chip2": "อธิบายได้ทุกคำตอบ",
  "home.chip3": "ทดสอบแล้วกว่า 200 รพ.",
  "home.teaser.title": "อยากรู้ไหมว่าทำไมถึงเชื่อได้",
  "home.teaser.body": "เราทำสิ่งที่ทีม AI ส่วนใหญ่ไม่กล้าโชว์ คือเดโม AI ที่ 'โกง' แบบสด ๆ และพิสูจน์ว่าโมเดลของเราไม่โกง",
  "home.teaser.cta": "ดูวิธีที่เราทำ",

  "predict.step1": "1. เลือกคนไข้",
  "predict.step1.note": "เคสตัวอย่างสมมติสำหรับสาธิตเท่านั้น ไม่ใช่ข้อมูลผู้ป่วยจริง",
  "predict.step2": "2. ดูค่าที่กรอก",
  "predict.vitals": "สัญญาณชีพ",
  "predict.labs": "ผลแล็บ",
  "predict.required": "จำเป็น",
  "predict.optional": "ไม่บังคับ",
  "predict.missing": "กรอกช่องที่มีจุดแดง (จำเป็น) ให้ครบก่อนเช็กความเสี่ยงนะ",
  "predict.invalid": "ลองเช็กค่าที่ไฮไลต์ไว้อีกที ค่านั้นอยู่นอกช่วงที่รับได้",
  "predict.button": "เช็กความเสี่ยง sepsis",
  "predict.scoring": "กำลังคิด…",
  "predict.status.checking": "กำลังเชื่อมต่อ…",
  "predict.status.online": "พร้อมใช้งาน",
  "predict.status.offline": "ออฟไลน์ โหมดตัวอย่าง",
  "predict.risk": "คะแนนความเสี่ยง",
  "predict.risk.tip": "โอกาสเกิด sepsis ภายใน 6 ชั่วโมง",
  "predict.source.live": "คำนวณสดโดยโมเดล",
  "predict.source.live.tip": "คะแนนนี้เพิ่งถูกคำนวณสดโดยโมเดล XGBoost ที่เทรนแล้วบนเซิร์ฟเวอร์ จากค่าที่คุณกรอกเข้าไป",
  "predict.source.precomputed": "ผลตัวอย่างที่คำนวณไว้ล่วงหน้า",
  "predict.source.precomputed.tip": "เป็นผลที่โมเดลคำนวณไว้ก่อนหน้าสำหรับเคสตัวอย่างนี้ ฝังไว้ให้หน้าโหลดทันที ลองแก้ค่าใดก็ได้แล้วกดเช็กเพื่อรันโมเดลแบบสด",
  "predict.gauge.sub": "ความเสี่ยงใน 6 ชม.",
  "predict.why": "ทำไมได้คะแนนนี้",
  "predict.why.body": "แท่ง<r>แดง</r>ดันความเสี่ยงขึ้น <v>เขียว</v>ดึงลง ไม่มีอะไรซ่อน เห็นชัดว่าโมเดลดูอะไรบ้าง",
  "predict.vs": "เทียบกับคะแนนข้างเตียง",
  "predict.vs.agree": "ข่าวดี ทั้งโมเดล ({pct}%) และ qSOFA เห็นตรงกันว่าต้องเฝ้าระวัง",
  "predict.vs.miss": "qSOFA ได้แค่ {q}/3 (ยังไม่เตือน) แต่โมเดลเตือนไว้แล้วถึง {pct}% ช่องว่างนี้คือสิ่งที่คะแนนข้างเตียงมองไม่เห็น",
  "predict.alarm": "จะเตือน",
  "predict.noalarm": "ไม่มีอะไร",
  "predict.empty.t": "ยังไม่มีผลลัพธ์",
  "predict.empty.b": "เลือกตัวอย่างด้านบน แล้วกดเช็กได้เลย",
  "predict.offline.bundled": "เซิร์ฟเวอร์โมเดลกำลังงีบอยู่ เลยโชว์ตัวอย่างที่บันทึกไว้แทน เปิดเซิร์ฟเวอร์เพื่อเช็กค่าที่กรอกเองแบบสด",
  "predict.offline.custom": "การเช็กแบบสดต้องใช้เซิร์ฟเวอร์โมเดล ซึ่งตอนนี้ออฟไลน์อยู่ ลองเลือกตัวอย่างด้านล่าง หรือเปิดเซิร์ฟเวอร์แล้วลองใหม่",
  "predict.disclaimer": "เป็นเครื่องมือช่วยตัดสินใจเท่านั้น ไม่ใช่การวินิจฉัย เทรนบนข้อมูลสังเคราะห์เพื่อสาธิต",
  "predict.ood": "ค่าที่กรอกผิดปกติ",
  "predict.ood.body": "ค่าชุดนี้ไม่สอดคล้องกันทางสรีรวิทยา และสุดขั้วเกินกว่าข้อมูลที่โมเดลเคยเรียนรู้ กรุณาตรวจสอบค่าที่กรอกอีกครั้ง (โดยเฉพาะ {var}) ก่อนเชื่อคะแนนนี้",
  "predict.ood.inputs": "ค่าที่กรอก",
  "predict.band.high": "เสี่ยงสูง",
  "predict.band.watch": "เริ่มต้องระวัง",
  "predict.band.low": "เสี่ยงต่ำ",
  "case.deteriorating.name": "อาการทรุด",
  "case.deteriorating.desc": "หัวใจเต้นเร็ว ไข้สูง ความดันตก แลคเตทพุ่ง เป็นสัญญาณก่อน sepsis แบบตำราเป๊ะ",
  "case.stable.name": "อาการปกติดี",
  "case.stable.desc": "สัญญาณชีพและผลแล็บปกติทุกอย่าง ควรขึ้นความเสี่ยงต่ำ",
  "case.occult.name": "ดูยาก ก้ำกึ่ง",
  "case.occult.desc": "ผิดปกติแค่นิดเดียว สังเกตยาก เป็นเคสที่การเตือนล่วงหน้าสำคัญที่สุด",
  "case.chronic.name": "โรคไตเรื้อรัง",
  "case.chronic.desc": "ครีอะตินีนสูงมานานแล้ว แต่อย่างอื่นคงที่ดี ไม่ควรทำให้ตกใจ",
  "f.heart_rate": "อัตราหัวใจ", "f.resp_rate": "อัตราหายใจ", "f.temperature": "อุณหภูมิ",
  "f.sbp": "ความดันบน", "f.dbp": "ความดันล่าง", "f.map": "ความดันเฉลี่ย", "f.spo2": "SpO₂",
  "f.gcs": "GCS", "f.fio2": "FiO₂", "f.wbc": "เม็ดเลือดขาว", "f.lactate": "แลคเตท",
  "f.creatinine": "ครีอะตินีน", "f.platelet": "เกล็ดเลือด", "f.bilirubin": "บิลิรูบิน",

  // ── หน้ารู้จักเรา (รวม trust + cheating AI) ──
  "feat.hero.eyebrow": "รู้จักวิธีการของเรา",
  "feat.hero.title": "จุดที่ AI เจ้าอื่นมักข้ามไป",
  "feat.hero.sub": "AI การแพทย์ส่วนใหญ่โชว์แค่ตัวเลขความแม่น แล้วหวังว่าจะไม่มีใครถามต่อ แต่เราโชว์ให้เห็นเลยว่าทดสอบยังไง แถมให้จับได้ด้วยว่า AI กำลังโกงอยู่หรือเปล่า แบบสด ๆ",

  "feat.how.title": "เราทำยังไง",
  "feat.how.s1.t": "แยกสิ่งที่ AI มองเห็น",
  "feat.how.s1.b": "กลุ่ม A คืออาการจริง สัญญาณชีพ ผลแล็บ กลุ่ม B คือการถูกวัด บ่อยแค่ไหน ล่าสุดเมื่อไหร่ วัดหรือเปล่า",
  "feat.how.s2.t": "เทรน 3 เวอร์ชัน",
  "feat.how.s2.b": "ตัวหนึ่งดูแค่อาการจริง ตัวหนึ่งดูแค่พฤติกรรมการวัด อีกตัวดูทั้งคู่ เทรนจากโรงพยาบาลเดียวกันหมด",
  "feat.how.s3.t": "ย้ายไปโรงพยาบาลใหม่",
  "feat.how.s3.b": "เอาทั้ง 3 ตัวไปทดสอบกับ 200+ โรงพยาบาลที่ไม่เคยเห็น แล้วดูว่าความแม่นเป็นยังไงต่อ",
  "feat.how.s4.t": "สาวหาสาเหตุ",
  "feat.how.s4.b": "วัดว่าแต่ละโมเดลพึ่งพฤติกรรมการวัดมากแค่ไหน แล้วโยงเข้ากับว่ามันร่วงหนักแค่ไหน",

  "feat.lead.kicker": "เตือนล่วงหน้า",
  "feat.lead.title": "จริง ๆ แล้วเตือนล่วงหน้าได้กี่ชั่วโมง",
  "feat.lead.lede": "เป้าหมายคือ label ล่วงหน้าแบบ <b>6 ชั่วโมง</b> ตายตัว แต่พอทดสอบกับผู้ป่วย sepsis ชุดที่กันไว้ใน MIMIC ความเสี่ยงจากโมเดลอาการจริงข้ามเกณฑ์เฝ้าระวังก่อน onset เฉลี่ยกลาง 6 ชั่วโมง และหลายรายเตือนได้เร็วกว่านั้นมาก",
  "feat.lead.hours": "ชั่วโมง",
  "feat.lead.h": " ชม.",
  "feat.lead.median": "ค่ากลางเวลาเตือนก่อน onset",
  "feat.lead.mean": "เฉลี่ย",
  "feat.lead.detect": "ตรวจเจอผู้ป่วย sepsis",
  "feat.lead.early6": "เตือน ≥6 ชม.ก่อน",
  "feat.lead.hist.title": "เวลาที่เตือนครั้งแรก",
  "feat.lead.hist.tip": "สำหรับผู้ป่วย sepsis แต่ละรายในชุดทดสอบ คือจำนวนชั่วโมงระหว่างการเตือนระดับเฝ้าระวังครั้งแรกของโมเดล กับเวลาเข้าเกณฑ์ Sepsis-3 จริง",
  "feat.lead.hist.x": "ชั่วโมงก่อน onset →",
  "feat.lead.hist.legend": "6 ชม.ขึ้นไป",
  "feat.lead.note": "ชุดทดสอบภายใน MIMIC เกณฑ์ระดับเฝ้าระวัง โมเดลอาการจริงล้วน เป็นข้อมูลสังเคราะห์ ดูหมายเหตุตามตรงด้านล่าง",

  "feat.trust.kicker": "หลักฐาน: ความน่าเชื่อถือข้ามรพ.",
  "feat.trust.title": "ย้ายโรงพยาบาลแล้วยังรอดไหม",
  "feat.trust.lede": "ทุกโมเดลตรงนี้เทรนบน <v>MIMIC-IV</v> (โรงพยาบาลเดียว) แล้วเอาไปทดสอบบน <r>eICU</r> (200+ รพ.ที่ไม่เคยเห็น) ช่องว่างระหว่างสองอันนี้แหละ คือสิ่งที่เดโมโรงพยาบาลเดียวไม่มีวันโชว์ให้เห็น",
  "feat.trust.model": "โมเดล",
  "feat.trust.selectPhysio": "ดูอาการจริง",
  "feat.trust.selectObs": "ดูพฤติกรรมการวัด",
  "feat.trust.selectCombined": "ดูทั้งคู่",
  "feat.trust.internal": "โรงพยาบาลเดิม",
  "feat.trust.external": "โรงพยาบาลใหม่",
  "feat.trust.horizon.v": "เตือนล่วงหน้า {h} ชม.",
  "feat.trust.prev": "{ds}: คนไข้ {p}",
  "feat.trust.prevNote": "eICU มีเคส sepsis น้อยกว่าโดยรวม แค่นี้ก็ทำให้โมเดลที่มั่นใจเกินไปพลาดได้แล้ว",
  "feat.trust.howread": "แต่ละการ์ดอ่านว่า <v>โรงพยาบาลเดิม</v> ไปจนถึง <r>โรงพยาบาลใหม่</r> กดปุ่มคำถามเล็ก ๆ เพื่อดูคำอธิบายง่าย ๆ",
  "feat.trust.roc": "ความแม่น: เส้น ROC",
  "feat.trust.calib": "ความซื่อสัตย์: calibration",
  "feat.trust.calib.body": "อยู่บนเส้นประ แปลว่าความมั่นใจตรงกับความจริง ถ้าเส้นตกลงต่ำกว่า แปลว่าโมเดลมั่นใจเกินจริงตอนอยู่โรงพยาบาลใหม่",
  "feat.trust.table": "เทียบทั้ง 3 แบบ",
  "feat.trust.col.model": "โมเดล",
  "feat.trust.col.auroc": "ความแม่น บ้าน→ใหม่",
  "feat.trust.col.drop": "ตก",
  "feat.trust.col.f1": "F1 บ้าน→ใหม่",
  "feat.trust.col.ece": "ซื่อสัตย์ บ้าน→ใหม่",
  "feat.trust.col.reliance": "พึ่งการวัด",
  "feat.chart.roc.x": "การเตือนเท็จ →",
  "feat.chart.roc.y": "↑ จับได้ทัน",
  "feat.chart.calib.x": "ความเสี่ยงที่ทำนาย →",
  "feat.chart.calib.y": "↑ เกิดขึ้นจริง",
  "feat.chart.rq4.x": "พึ่งพาการวัด →",
  "feat.chart.rq4.y": "↑ ความแม่นที่เสียไป",
  "feat.legend.home": "โรงพยาบาลเดิม",
  "feat.legend.new": "โรงพยาบาลใหม่",
  "feat.legend.perfect": "เส้นสมบูรณ์แบบ",

  "feat.real.kicker": "ยืนยันด้วยข้อมูลจริง",
  "feat.real.title": "ยืนยันแล้วบนข้อมูลคลินิกจริงที่มีสิทธิ์เข้าถึง",
  "feat.real.lede": "แพทเทิร์นข้างบนเป็นของจริง แต่ทดสอบบนข้อมูลสังเคราะห์ เราจึงรัน pipeline เดียวกันซ้ำบนข้อมูลจริงที่ไม่ระบุตัวตนจาก PhysioNet (MIMIC-IV และ eICU) ที่ได้รับสิทธิ์เข้าถึงแล้ว <b>ในระดับประชากรจริง</b> ไม่ใช่แค่ทดลองนำร่องเล็ก ๆ",
  "feat.real.stays": "ราย (ICU stays)",
  "feat.real.corr": "ค่าสหสัมพันธ์ระหว่างการพึ่งพฤติกรรมการวัดกับการร่วงของ AUROC ทั้ง 3 โมเดล: r = {r} — ทิศทางเดียวกับผลบนข้อมูลสังเคราะห์ (มีแค่ 3 จุดข้อมูลระดับโมเดล ควรอ่านว่าทิศทางสอดคล้องกัน ไม่ใช่ correlation ที่ทางสถิติหนักแน่นในตัวเอง)",
  "feat.real.caveat.title": "อ่านก่อนอ้างอิงตัวเลขนี้",
  "feat.real.caveat.body": "AUROC คือตัวชี้วัดที่เชื่อถือได้ที่นี่ — อัตรา sepsis จริงใน eICU (1.9% ของแถว) ต่ำกว่า MIMIC (8.3%) ราว 4 เท่า ซึ่งดึง AUPRC ลงตามโครงสร้างสำหรับทุกโมเดลไม่ว่าคุณภาพจะดีแค่ไหน (ฐานของ AUPRC เองก็ผันตามความชุก) จึงต้องอ่านคู่กับความชุกเสมอ ไม่ใช่ดูเดี่ยวๆ อันดับการร่วงของ AUROC ข้างบน (อาการจริงเสถียรสุด พฤติกรรมการวัดร่วงสุด) คือข้อสรุปที่เชื่อถือได้ และค่า F1 ก็เล่าเรื่องเดียวกัน ส่วนคะแนน qSOFA/NEWS2 แบบ rule-based ได้ผลใกล้เคียงการสุ่ม (AUROC ≈ 0.50) บนงานข้อมูลจริงนี้ — ไม่ใช่บั๊ก แต่เป็นผลที่คาดไว้ตามตำรา: คะแนนพวกนี้ออกแบบมาประเมินความรุนแรง ณ จุดดูแล ไม่ได้ออกแบบมาพยากรณ์การทรุดตัวล่วงหน้า 6 ชั่วโมง",

  "feat.cheat.kicker": "ลองเล่นเอง",
  "feat.cheat.title.a": "จับ AI",
  "feat.cheat.title.cheat": "กำลังโกง",
  "feat.cheat.lede": "งานเดียวกัน โรงพยาบาลที่เทรนก็ที่เดียวกัน ต่างกันแค่สวิตช์เดียว ที่กำหนดว่าโมเดลดูอะไรได้ ระหว่าง <v>ตัวคนไข้</v> กับ <r>นิสัยการวัดของโรงพยาบาล</r> แล้วเราส่งทั้งคู่ไปโรงพยาบาลที่ไม่เคยเห็นมาก่อน",
  "feat.cheat.hint": "แตะฝั่งไหนก็ได้ เพื่อเปลี่ยนสิ่งที่ AI มองเห็น",
  "feat.cheat.switch.patient": "อ่านอาการคนไข้",
  "feat.cheat.switch.patient.sub": "ดูอาการจริงเท่านั้น",
  "feat.cheat.switch.chart": "อ่านใบชาร์ต",
  "feat.cheat.switch.chart.sub": "ดูพฤติกรรมการวัด",
  "feat.cheat.now.chart": "กำลังดู: AI ที่อ่านใบชาร์ต",
  "feat.cheat.now.patient": "กำลังดู: AI ที่อ่านอาการคนไข้",
  "feat.cheat.home": "โรงพยาบาลเดิม",
  "feat.cheat.home.sub": "ที่เทรนมา",
  "feat.cheat.unseen": "โรงพยาบาลใหม่เอี่ยม",
  "feat.cheat.unseen.sub": "200+ แห่ง ไม่เคยเห็นมาก่อน",
  "feat.cheat.collapsed": "ร่วง −{drop}%",
  "feat.cheat.coinflip": "แทบไม่ต่างจากโยนเหรียญ ทั้งที่เป็นคนไข้ที่มันควรจะช่วยได้จริง ๆ",
  "feat.cheat.verdict.bad": "สรุป เชื่อถือไม่ได้เมื่อย้ายโรงพยาบาล",
  "feat.cheat.verdict.good": "สรุป ใช้ได้ข้ามโรงพยาบาล",
  "feat.cheat.verdict.bad.body": "เก่งตอนอยู่บ้าน พังเมื่อไปที่อื่น เพราะมันเรียนรู้แค่นิสัยของโรงพยาบาลนี้ ไม่ได้เรียนว่า sepsis หน้าตาเป็นแบบไหน",
  "feat.cheat.verdict.good.body": "ไปโรงพยาบาลที่ไม่เคยเห็นก็ยังทำได้ดีเหมือนเดิม เพราะมันเรียนรู้ที่ตัวคนไข้ ไม่ใช่เอกสาร",
  "feat.cheat.drop.label": "ความแม่นที่หายไปที่โรงพยาบาลใหม่",
  "feat.cheat.reliance.title": "โกงมากแค่ไหน",
  "feat.cheat.reliance.body": "สัดส่วนการตัดสินใจที่มาจากพฤติกรรมการวัด แทนที่จะมาจากอาการจริง",
  "feat.cheat.reliance.meter": "มาจากพฤติกรรมการวัด",
  "feat.cheat.reliance.left": "อ่านอาการคนไข้",
  "feat.cheat.reliance.right": "อ่านใบชาร์ต",
  "feat.cheat.ece.label": "ความซื่อสัตย์ที่เปลี่ยนไป",
  "feat.cheat.best.label": "ดูดีที่สุดตอนอยู่บ้านไหม",
  "feat.cheat.best.yes": "ใช่ นั่นแหละคือกับดัก",
  "feat.cheat.best.no": "ไม่ ถ่อมตัวแต่ซื่อตรง",
  "feat.cheat.looks.cheat": "ตัวโกงดูอะไรอยู่",
  "feat.cheat.looks.honest": "โมเดลซื่อสัตย์ดูอะไรอยู่",
  "feat.cheat.looks.body.cheat": "สัญญาณเด่นเรียงลำดับ ทุกตัวเกี่ยวกับการวัด ไม่มีตัวไหนเกี่ยวกับคนไข้เลย",
  "feat.cheat.looks.body.honest": "สัญญาณเด่นเรียงลำดับ ทุกตัวเป็นอาการจริงของคนไข้",
  "feat.cheat.tag.process": "การวัด",
  "feat.cheat.tag.physiology": "อาการจริง",
  "feat.cheat.rq4.title": "ทำไมถึงเป็นแบบนี้",
  "feat.cheat.rq4.body": "ในทั้ง 3 โมเดล ยิ่งพึ่งพฤติกรรมการวัดมาก ยิ่งร่วงหนักเมื่อย้ายโรงพยาบาล ความสัมพันธ์นี้เกือบเป็นเส้นตรงเป๊ะ",
  "feat.cheat.rq4.corr": "สหสัมพันธ์ r = {r}",

  "feat.robust.kicker": "ความทนทาน",
  "feat.robust.title": "ข้อมูลรก ๆ แล้วยังไหวไหม",
  "feat.robust.lede": "เวชระเบียนจริงมีข้อมูลขาด เครื่องมือมี noise และคนกรอกผิด เราจำลองข้อมูลบกพร่อง 3 แบบบนชุดทดสอบที่กันไว้ แล้ววัดซ้ำที่ความรุนแรงเพิ่มขึ้น — โมเดล<b>โค้งงอ ไม่หัก</b>",
  "feat.robust.missing.t": "ข้อมูลขาดหาย",
  "feat.robust.missing.x": "% ของค่าที่ถูกลบทิ้ง",
  "feat.robust.noise.t": "สัญญาณรบกวน",
  "feat.robust.noise.x": "× ความกว้างปกติของแต่ละค่า",
  "feat.robust.error.t": "กรอกผิดพลาด",
  "feat.robust.error.x": "% ของค่าที่กรอกผิด",
  "feat.robust.yaxis": "ยังแม่น (AUROC)",
  "feat.robust.note": "ชุดทดสอบภายใน MIMIC โมเดลอาการจริงล้วน กำหนด seed คงที่ แม้ข้อมูลหายไปครึ่งหนึ่ง AUROC ยังราว 0.90 เป็นข้อมูลสังเคราะห์ ดูหมายเหตุตามตรงด้านล่าง",
  "feat.note.title": "หมายเหตุตามตรง",
  "feat.note.body": "ตัวเลขข้ามโรงพยาบาลและ SHAP ด้านบนยืนยันแล้วบนข้อมูลจริงที่ผ่าน credential ของ MIMIC-IV และ eICU ไม่ใช่แค่ข้อมูลสังเคราะห์ — ดูหัวข้อ real-data validation ด้านบน ส่วนกราฟเตือนล่วงหน้าและความทนทานต่อข้อมูลเสียในหน้านี้ยังเป็นข้อมูลสังเคราะห์ ระหว่างที่ขยาย pipeline เดียวกันไปใช้กับสองส่วนนี้ต่อ — วิธีการจริง ผลข้ามโรงพยาบาลจริง เหลืออีกสองกราฟที่รอข้อมูลจริง",
  "feat.cta": "ลองเช็กความเสี่ยงเลย",

  "model.physio": "อาการจริง",
  "model.obs": "พฤติกรรมการวัด",
  "model.combined": "รวมทั้งคู่",

  "g.auroc": "วัดว่าโมเดลจัดอันดับคนไข้ที่จะป่วยไว้เหนือคนที่ไม่ป่วยได้ดีแค่ไหน 1.0 คือสมบูรณ์แบบ 0.5 คือเดาสุ่ม",
  "g.auprc": "คล้ายความแม่นทั่วไปแต่เน้นเคส sepsis ที่พบน้อย ค่าจะตกถ้าโรงพยาบาลนั้นมีเคสน้อยกว่า ต้องดูคู่กับความชุกเสมอ",
  "g.ece": "ดูว่าตัวเลขเปอร์เซ็นต์ตรงกับความจริงแค่ไหน ถ้าบอก 'เสี่ยง 30%' แล้วคนกลุ่มนั้นเป็นจริง 30% ไหม ยิ่งต่ำยิ่งดี",
  "g.brier": "ตัวเลขเดียวที่รวมทั้งความแม่นและความซื่อสัตย์ ยิ่งต่ำยิ่งดี",
  "g.reliance": "สัดส่วนการตัดสินใจที่มาจากพฤติกรรมการวัด วัดบ่อยแค่ไหน ล่าสุดเมื่อไหร่ แทนอาการจริงของคนไข้",
  "g.shap": "แจกแจงว่าทำไมผลทำนายนี้ถึงออกมาแบบนี้ แต่ละสัญญาณดันความเสี่ยงขึ้นหรือลงมากแค่ไหน",
  "g.drop": "ความแม่นที่หายไปเมื่อย้ายโมเดลจากโรงพยาบาลที่เทรนไปยังโรงพยาบาลใหม่",
  "g.qsofa": "คะแนนข้างเตียงแบบเร็ว 3 ข้อ ต้องได้ 2 ขึ้นไปถึงจะเตือน มักพลาดเคสระยะแรกหรืออาการไม่ชัด",
  "g.news2": "คะแนนเตือนล่วงหน้ามาตรฐานจากสัญญาณชีพ ยิ่งสูงยิ่งอาการหนัก ตั้งแต่ 7 ขึ้นไปถือว่าเสี่ยงสูง",

  "be.connecting.t": "กำลังปลุกโมเดล…",
  "be.connecting.b": "รอสักครู่ กำลังเช็กโมเดลแบบสด",
  "be.offline.t": "เซิร์ฟเวอร์โมเดลกำลังงีบอยู่",
  "be.offline.b": "ตัวอย่างและเดโมยังใช้ได้จากผลที่บันทึกไว้ การเช็กแบบสดต้องเปิดเซิร์ฟเวอร์ก่อน",
  "be.offline.startwith": "เปิดด้วยคำสั่ง",
  "be.retry": "ลองอีกที",
  "be.dismiss": "รับทราบ",
  "be.online.t": "เชื่อมต่อแล้ว",
  "be.online.b": "พร้อมเช็กแบบสดแล้ว",
};

const DICT: Record<Lang, Record<string, string>> = { en, th };

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string, vars?: Record<string, string | number>) => string };
const LangCtx = createContext<Ctx>({ lang: "en", setLang: () => {}, t: (k) => k });
export const useLang = () => useContext(LangCtx);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = (typeof window !== "undefined" && localStorage.getItem("vs-lang")) as Lang | null;
    if (saved === "en" || saved === "th") setLangState(saved);
    if (typeof document !== "undefined") document.documentElement.lang = saved || "en";
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem("vs-lang", l); } catch {}
    if (typeof document !== "undefined") document.documentElement.lang = l;
  }, []);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => {
    let s = DICT[lang][key] ?? DICT.en[key] ?? key;
    if (vars) for (const k of Object.keys(vars)) s = s.replaceAll(`{${k}}`, String(vars[k]));
    return s;
  }, [lang]);

  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

/** Renders translated copy that contains simple <b>, <v> (mint/veritas), <r> (coral/deceit)
 *  inline tags; used for the lede paragraphs. */
export function Rich({ k, vars }: { k: string; vars?: Record<string, string | number> }) {
  const { t } = useLang();
  const raw = t(k, vars);
  const parts = raw.split(/(<\/?[bvr]>)/g);
  const out: React.ReactNode[] = [];
  let mode: "b" | "v" | "r" | null = null;
  parts.forEach((p, i) => {
    if (p === "<b>") mode = "b";
    else if (p === "<v>") mode = "v";
    else if (p === "<r>") mode = "r";
    else if (p === "</b>" || p === "</v>" || p === "</r>") mode = null;
    else if (p) {
      const cls = mode === "v" ? "text-mint-deep font-semibold" : mode === "r" ? "text-coral-deep font-semibold" : mode === "b" ? "font-semibold text-bone" : "";
      out.push(cls ? <span key={i} className={cls}>{p}</span> : <span key={i}>{p}</span>);
    }
  });
  return <>{out}</>;
}

export function LanguageToggle() {
  const { lang, setLang } = useLang();
  return (
    <div role="group" aria-label="Language" className="flex items-center rounded-pill border border-ink-400/70 bg-white p-1 font-display text-[12px] font-semibold">
      {(["en", "th"] as Lang[]).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          aria-label={l === "en" ? "English" : "ภาษาไทย"}
          className={`rounded-pill px-2.5 py-1.5 transition-colors ${lang === l ? "bg-mint-soft text-mint-deep" : "text-bone-faint hover:text-bone-dim"}`}
        >
          {l === "en" ? "EN" : "ไทย"}
        </button>
      ))}
    </div>
  );
}
