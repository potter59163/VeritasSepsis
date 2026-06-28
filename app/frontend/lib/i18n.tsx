"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Lang = "en" | "th";

/* ─────────────────────────────────────────────────────────────
   Dictionary. Keys are flat dot-strings. {placeholders} are filled
   by t(key, { placeholder: value }). Technical tokens (AUROC, MIMIC,
   eICU, numbers) are intentionally left untranslated in both.
   ───────────────────────────────────────────────────────────── */
const en: Record<string, string> = {
  "nav.tagline": "Proof of trust for medical AI",
  "nav.start": "Start here",
  "nav.overview": "Overview",
  "nav.predict": "Predict",
  "nav.trust": "Cross-Hospital Trust",
  "nav.cheating": "The Cheating AI",

  "footer.left": "VeritasSepsis · TICTA 2026 · Decision support — not a diagnosis",
  "footer.right": "MIMIC-IV ↔ eICU · Synthetic demonstration data · No real patient records",

  // ── Home / Overview ──
  "home.badge": "TICTA 2026 · Explainable Medical AI",
  "home.h1a": "Is the model reading the",
  "home.h1patient": "patient",
  "home.h1b": "or just reading the",
  "home.h1chart": "chart",
  "home.lede": "Sepsis models hit high accuracy by quietly learning <b>how often a patient is measured</b> — an artefact of one hospital's habits — instead of the patient's physiology. It looks brilliant at home and fails on transfer. VeritasSepsis predicts sepsis 6 hours early, explains every alert, and <v>proves which kind of model you actually have.</v>",
  "home.tryLive": "Try a live prediction →",
  "home.seeCheat": "See the cheating AI",
  "home.card1.kicker": "The honest model",
  "home.card1.unit": "AUROC on a new hospital",
  "home.card1.sub": "Only −{drop}% from home. Reads physiology — it travels.",
  "home.card2.kicker": "The cheating model",
  "home.card2.unit": "AUROC collapse on transfer",
  "home.card2.sub": "Best-looking at home ({int}), worst on eICU ({ext}). Reads the measurement process.",
  "home.card3.kicker": "The link (RQ4)",
  "home.card3.unit": "reliance ↔ collapse correlation",
  "home.card3.sub": "The more a model leans on measurement behaviour, the harder it falls across hospitals.",
  "home.pillar1.title": "Early-warning, explained",
  "home.pillar1.body": "Enter a patient's vitals and labs. Get a 6-hour sepsis risk, a SHAP breakdown of why, and a side-by-side with qSOFA and NEWS2 — which often miss the subtle cases.",
  "home.pillar1.cta": "Open predictor",
  "home.pillar2.title": "Cross-hospital trust",
  "home.pillar2.body": "MIMIC-IV beside eICU. Watch AUROC, AUPRC and calibration move when the model leaves the hospital it was trained in. This is the question regulators actually ask.",
  "home.pillar2.cta": "Open dashboard",
  "home.pillar3.title": "The cheating AI",
  "home.pillar3.body": "One switch. 'Reads the patient' vs 'reads the chart.' Watch the same accuracy hold — or collapse — in front of you. The clearest 30 seconds in the whole project.",
  "home.pillar3.cta": "Run the demo",
  "home.pillar.killer": "Killer feature",
  "home.how.title": "How the proof works",
  "home.how.s1.t": "Split the features",
  "home.how.s1.b": "Group A = real physiology (vitals, labs). Group B = the observation process (how often, how recently, whether measured at all).",
  "home.how.s2.t": "Train three models",
  "home.how.s2.b": "A only, B only, A+B — on MIMIC-IV. Each tells a different story about what the model learned.",
  "home.how.s3.t": "Move hospitals",
  "home.how.s3.b": "Test on eICU (200+ sites). Measure the AUROC drop and the calibration drift under real distribution shift.",
  "home.how.s4.t": "Trace the cause",
  "home.how.s4.b": "SHAP measures each model's reliance on the process. We correlate reliance with the collapse — and there it is.",
  "home.how.foot": "Sepsis-3 labeling · XGBoost · SHAP (TreeExplainer) · Brier / ECE calibration · synthetic demonstration data — zero real patient records leave the local machine.",

  // ── Start here ──
  "start.kicker": "Start here · a 60-second tour",
  "start.title": "What this is, in plain words",
  "start.lede": "VeritasSepsis is a tool that warns about sepsis 6 hours early — and, more importantly, proves whether that warning can be trusted at a different hospital. Here's the whole idea before you click anything.",
  "start.idea.title": "The one idea",
  "start.idea.body": "Imagine two students who both pass an exam. One understands the material — they'll pass anywhere. The other memorised that 'questions the teacher stood near are important' — brilliant in that classroom, fails in a new one. Sepsis AI is exactly like this:",
  "start.idea.honest": "Reads the patient",
  "start.idea.honest.b": "Looks at real signs (fever, blood pressure, lab values). Move hospitals — still accurate.",
  "start.idea.cheat": "Reads the chart",
  "start.idea.cheat.b": "Secretly notices that nurses measure sicker patients more often, and uses that instead of real symptoms. Brilliant at its home hospital, collapses elsewhere — because every hospital measures differently.",
  "start.idea.foot": "This whole site exists to show that second kind of AI cheating — and why it's dangerous in real care.",
  "start.tour.title": "The four pages",
  "start.tour.overview.t": "Overview",
  "start.tour.overview.b": "The cover. What the project is, plus three headline numbers. Just read.",
  "start.tour.predict.t": "Predict",
  "start.tour.predict.b": "The real tool. Pick an example patient → get a 6-hour sepsis risk, the reasons why, and a comparison with the bedside scores doctors use today.",
  "start.tour.trust.t": "Cross-Hospital Trust",
  "start.tour.trust.b": "The proof. Scores at the training hospital (MIMIC) vs a new one (eICU), side by side. The bigger the gap, the less you can trust it.",
  "start.tour.cheating.t": "The Cheating AI",
  "start.tour.cheating.b": "The highlight. One switch: 'reads the patient' vs 'reads the chart'. Flip it and watch the new-hospital score collapse in front of you.",
  "start.tour.go": "Go →",
  "start.order.title": "Best order to look (for a demo)",
  "start.order.body": "Overview → The Cheating AI (show the trick) → Cross-Hospital Trust (prove it with charts) → Predict (the real tool).",
  "start.note.title": "One honest note",
  "start.note.body": "The models and methods are 100% real (real XGBoost, real SHAP, real cross-hospital evaluation). The data is synthetic for now — we're awaiting PhysioNet access. So the numbers prove the method works; they are not real clinical results yet. Same pipeline runs on real data once approved.",
  "start.cta.predict": "Try the predictor →",
  "start.cta.cheating": "Jump to the cheating AI →",

  // ── Predict ──
  "predict.kicker": "Page 01 · Early-warning",
  "predict.title": "Sepsis risk, explained.",
  "predict.lede": "Pick an example patient (or type your own values), press Predict, and you'll get a 6-hour sepsis risk, the reasons behind it, and how it compares to the bedside scores qSOFA and NEWS2.",
  "predict.step1": "Step 1 · choose a patient",
  "predict.step2": "Step 2 · review the values",
  "predict.vitals": "Vital signs",
  "predict.labs": "Laboratory",
  "predict.button": "Predict 6-hour sepsis risk →",
  "predict.scoring": "Scoring…",
  "predict.status.checking": "connecting…",
  "predict.status.online": "live model",
  "predict.status.offline": "offline · demo data",
  "predict.risk": "Predicted risk",
  "predict.risk.tip": "The 6-hour chance sepsis begins.",
  "predict.gauge.sub": "6-hour sepsis risk",
  "predict.why": "Why this score",
  "predict.why.body": "<r>Red</r> bars pushed the risk up, <v>teal</v> pushed it down. Nothing hidden — you see exactly what the model used.",
  "predict.vs": "Versus the bedside scores",
  "predict.vs.agree": "The model ({pct}%) and qSOFA agree — this patient needs attention.",
  "predict.vs.miss": "qSOFA scores {q}/3 (below its alarm line), yet the model already flags {pct}% risk. That gap is the early warning bedside scores miss.",
  "predict.alarm": "would alarm",
  "predict.noalarm": "would NOT alarm",
  "predict.empty.t": "No prediction yet.",
  "predict.empty.b": "Pick an example above, then press Predict.",
  "predict.offline.bundled": "Model server is offline — showing this saved example. Start the server for live scoring of your own values.",
  "predict.offline.custom": "Live scoring needs the model server, which is offline right now. Pick an example below, or start the server and try again.",
  "predict.disclaimer": "Decision support only — not a diagnosis. Trained on synthetic data for demonstration.",
  "predict.band.high": "High risk",
  "predict.band.watch": "Elevated",
  "predict.band.low": "Low risk",
  // demo case names/descriptions
  "case.deteriorating.name": "Deteriorating — early sepsis",
  "case.deteriorating.desc": "Tachycardic, febrile, hypotensive, rising lactate. Classic pre-sepsis trajectory.",
  "case.stable.name": "Stable patient",
  "case.stable.desc": "Normal vitals and labs. Low predicted risk expected.",
  "case.occult.name": "Occult / borderline",
  "case.occult.desc": "Subtle derangements only — the hard case where lead-time matters most.",
  "case.chronic.name": "Chronic kidney disease (not septic)",
  "case.chronic.desc": "Persistently high creatinine but otherwise stable — should NOT alarm on physiology.",
  // field labels
  "f.heart_rate": "Heart rate", "f.resp_rate": "Resp. rate", "f.temperature": "Temperature",
  "f.sbp": "Systolic BP", "f.dbp": "Diastolic BP", "f.map": "Mean art. press.", "f.spo2": "SpO₂",
  "f.gcs": "GCS", "f.fio2": "FiO₂", "f.wbc": "WBC", "f.lactate": "Lactate",
  "f.creatinine": "Creatinine", "f.platelet": "Platelet", "f.bilirubin": "Bilirubin",

  // ── Trust ──
  "trust.kicker": "Page 02 · Cross-hospital trust",
  "trust.title": "Does it survive the move?",
  "trust.lede": "Every model here was trained on <v>MIMIC-IV</v> (one hospital) and tested on <r>eICU</r> (200+ hospitals). The gap between the two curves is the part that doesn't transfer — the part you can't see from a single-hospital paper.",
  "trust.internal": "Internal",
  "trust.external": "External",
  "trust.horizon": "Horizon",
  "trust.horizon.v": "{h}h before onset",
  "trust.prev": "{ds} · prevalence {p}",
  "trust.prevNote": "Lower eICU prevalence is itself a shift — it pushes a confident model to over-predict.",
  "trust.howread": "Each card reads <v>MIMIC (home)</v> → <r>eICU (new hospital)</r>. Hover the (?) on any metric for a plain-language explanation.",
  "trust.roc": "Discrimination · ROC",
  "trust.calib": "Calibration · reliability",
  "trust.calib.body": "On the diagonal = honest probabilities. The eICU curve falling below it means the model over-states risk at the new hospital — exactly what calibration metrics, not AUROC, reveal.",
  "trust.table": "All three models, side by side",
  "trust.col.model": "Model",
  "trust.col.auroc": "AUROC int→ext",
  "trust.col.drop": "drop",
  "trust.col.ece": "ECE int→ext",
  "trust.col.reliance": "process reliance",
  "model.physio": "Physiology",
  "model.obs": "Observation-process",
  "model.combined": "Combined A+B",

  // ── Cheating AI ──
  "cheat.kicker": "Page 03 · The killer demo",
  "cheat.title.a": "Watch the AI",
  "cheat.title.cheat": "cheat",
  "cheat.lede": "Same task. Same training hospital. One switch decides what the model is allowed to look at — the <v>patient's body</v>, or the <r>hospital's measuring habits</r>. Then we send both to a hospital they've never seen. Flip it.",
  "cheat.hint": "↓ tap a side to change what the AI is allowed to see ↓",
  "cheat.switch.patient": "Reads the patient",
  "cheat.switch.patient.sub": "physiology only",
  "cheat.switch.chart": "Reads the chart",
  "cheat.switch.chart.sub": "measurement process",
  "cheat.now.chart": "now showing: the AI that reads the chart",
  "cheat.now.patient": "now showing: the AI that reads the patient",
  "cheat.home": "Home hospital",
  "cheat.home.sub": "where it was trained",
  "cheat.unseen": "Never seen before",
  "cheat.unseen.sub": "200+ different hospitals",
  "cheat.collapsed": "collapsed −{drop}%",
  "cheat.coinflip": "Barely better than a coin-flip on patients it must actually help.",
  "cheat.verdict.bad": "Verdict · cannot be trusted on transfer",
  "cheat.verdict.good": "Verdict · holds across hospitals",
  "cheat.verdict.bad.body": "Brilliant at home, broken away. It learned how this hospital measures, not how sepsis looks.",
  "cheat.verdict.good.body": "It keeps its word at a hospital it has never seen. It learned the patient, not the paperwork.",
  "cheat.drop.label": "accuracy drop on the new hospital",
  "cheat.reliance.title": "How much it's cheating",
  "cheat.reliance.body": "Share of the model's decisions driven by measurement behaviour rather than physiology (from SHAP).",
  "cheat.reliance.meter": "on measurement behaviour",
  "cheat.reliance.left": "reads the patient",
  "cheat.reliance.right": "reads the chart",
  "cheat.ece.label": "Calibration error shift",
  "cheat.best.label": "Looks best at home?",
  "cheat.best.yes": "yes — and that's the trap",
  "cheat.best.no": "no — honestly modest",
  "cheat.looks.cheat": "What the cheat looks at",
  "cheat.looks.honest": "What the honest model looks at",
  "cheat.looks.body.cheat": "Top signals by mean |SHAP|. All of them are about the measuring, not the patient.",
  "cheat.looks.body.honest": "Top signals by mean |SHAP|. All of them are real physiology.",
  "cheat.tag.process": "process",
  "cheat.tag.physiology": "physiology",
  "cheat.rq4.title": "Why it happens — the law behind the trick (RQ4)",
  "cheat.rq4.body": "Across all three models, the more a model leans on the measurement process, the harder it collapses across hospitals. The relationship is almost perfectly linear.",
  "cheat.rq4.corr": "correlation r = {r}",
  "cheat.foot": "Synthetic demonstration data · the same analysis runs on real MIMIC-IV ↔ eICU locally · decision support, not diagnosis",

  // ── glossary (tooltips) ──
  "g.auroc": "How well the model ranks a patient who will get sepsis above one who won't. 1.0 = perfect, 0.5 = a coin-flip.",
  "g.auprc": "Like AUROC but focused on the rare sepsis cases. It drops when the disease is less common at a hospital, so always read it next to that hospital's rate.",
  "g.ece": "How honest the probabilities are. If it says '30% risk', do 30% of those patients really get sepsis? Lower is better; 0 is perfect.",
  "g.brier": "Overall error of the predicted probabilities (lower is better). A single score that blends accuracy and honesty.",
  "g.reliance": "Share of the model's decision that comes from measurement behaviour (how often/recently a patient was measured) instead of their actual physiology.",
  "g.shap": "A breakdown of why this prediction came out the way it did — how much each sign pushed the risk up or down.",
  "g.drop": "How much performance is lost when the model is moved from the hospital it trained on (MIMIC-IV) to a brand-new one (eICU).",
  "g.qsofa": "A quick 3-point bedside score for sepsis risk. Needs ≥2 points to flag — it often misses early/subtle cases.",
  "g.news2": "A standard early-warning score (0+) from vital signs. Higher means sicker; ≥7 is high risk.",

  // ── backend toast ──
  "be.connecting.t": "Connecting to the model server…",
  "be.connecting.b": "Checking the live sepsis model. This takes a moment.",
  "be.offline.t": "Model server is offline",
  "be.offline.b": "Dashboards and examples still work from bundled results. Live prediction on new inputs needs the server.",
  "be.offline.startwith": "start it with",
  "be.retry": "Retry now",
  "be.dismiss": "Dismiss",
  "be.online.t": "Connected to the model server",
  "be.online.b": "Live predictions are ready.",
};

const th: Record<string, string> = {
  "nav.tagline": "พิสูจน์ความน่าเชื่อถือของ AI การแพทย์",
  "nav.start": "เริ่มที่นี่",
  "nav.overview": "ภาพรวม",
  "nav.predict": "ทำนาย",
  "nav.trust": "ความเชื่อถือข้ามรพ.",
  "nav.cheating": "AI ที่โกง",

  "footer.left": "VeritasSepsis · TICTA 2026 · เครื่องมือช่วยตัดสินใจ — ไม่ใช่การวินิจฉัย",
  "footer.right": "MIMIC-IV ↔ eICU · ข้อมูลสาธิตสังเคราะห์ · ไม่มีข้อมูลผู้ป่วยจริง",

  "home.badge": "TICTA 2026 · AI การแพทย์ที่อธิบายได้",
  "home.h1a": "โมเดลกำลังอ่าน",
  "home.h1patient": "อาการคนไข้",
  "home.h1b": "หรือแค่อ่าน",
  "home.h1chart": "ใบชาร์ต",
  "home.lede": "โมเดลทำนาย sepsis ได้แม่นเพราะแอบเรียนรู้ว่า <b>คนไข้ถูกวัดบ่อยแค่ไหน</b> — ซึ่งเป็นนิสัยการบันทึกของโรงพยาบาลเดียว ไม่ใช่อาการจริงของคนไข้ มันดูเก่งมากในบ้านตัวเอง แต่พังเมื่อย้ายโรงพยาบาล VeritasSepsis ทำนาย sepsis ล่วงหน้า 6 ชั่วโมง อธิบายทุกการเตือน และ <v>พิสูจน์ว่าจริง ๆ แล้วคุณมีโมเดลแบบไหน</v>",
  "home.tryLive": "ลองทำนายสด →",
  "home.seeCheat": "ดู AI ที่โกง",
  "home.card1.kicker": "โมเดลซื่อสัตย์",
  "home.card1.unit": "AUROC ที่โรงพยาบาลใหม่",
  "home.card1.sub": "ตกแค่ −{drop}% จากบ้าน อ่านอาการจริง — ย้ายที่ก็ยังแม่น",
  "home.card2.kicker": "โมเดลที่โกง",
  "home.card2.unit": "AUROC ร่วงตอนย้ายรพ.",
  "home.card2.sub": "ดูดีสุดในบ้าน ({int}) แต่แย่สุดบน eICU ({ext}) เพราะอ่านพฤติกรรมการวัด",
  "home.card3.kicker": "ความเชื่อมโยง (RQ4)",
  "home.card3.unit": "สหสัมพันธ์ พึ่งการวัด ↔ ความพัง",
  "home.card3.sub": "ยิ่งโมเดลพึ่งพฤติกรรมการวัดมาก ยิ่งร่วงหนักเมื่อข้ามโรงพยาบาล",
  "home.pillar1.title": "เตือนล่วงหน้า + อธิบายได้",
  "home.pillar1.body": "กรอกสัญญาณชีพและค่าแล็บของคนไข้ รับความเสี่ยง sepsis ใน 6 ชม. พร้อมเหตุผล (SHAP) และเทียบกับ qSOFA และ NEWS2 ที่มักพลาดเคสที่อาการไม่ชัด",
  "home.pillar1.cta": "เปิดตัวทำนาย",
  "home.pillar2.title": "ความเชื่อถือข้ามโรงพยาบาล",
  "home.pillar2.body": "MIMIC-IV เทียบ eICU ดู AUROC, AUPRC และ calibration ขยับเมื่อโมเดลออกจากโรงพยาบาลที่เทรนมา นี่คือคำถามที่หน่วยกำกับถามจริง",
  "home.pillar2.cta": "เปิดแดชบอร์ด",
  "home.pillar3.title": "AI ที่โกง",
  "home.pillar3.body": "สวิตช์เดียว 'อ่านอาการคนไข้' กับ 'อ่านใบชาร์ต' ดูความแม่นที่คงอยู่ — หรือพังต่อหน้า 30 วินาทีที่ชัดที่สุดในโปรเจค",
  "home.pillar3.cta": "เล่นเดโม",
  "home.pillar.killer": "ฟีเจอร์เด็ด",
  "home.how.title": "วิธีพิสูจน์ทำงานยังไง",
  "home.how.s1.t": "แยกฟีเจอร์",
  "home.how.s1.b": "กลุ่ม A = อาการจริง (สัญญาณชีพ, แล็บ) กลุ่ม B = กระบวนการวัด (วัดบ่อยแค่ไหน ล่าสุดเมื่อไหร่ วัดหรือเปล่า)",
  "home.how.s2.t": "เทรน 3 โมเดล",
  "home.how.s2.b": "A อย่างเดียว, B อย่างเดียว, A+B บน MIMIC-IV แต่ละตัวเล่าเรื่องต่างกันว่าโมเดลเรียนรู้อะไร",
  "home.how.s3.t": "ย้ายโรงพยาบาล",
  "home.how.s3.b": "ทดสอบบน eICU (200+ แห่ง) วัดการตกของ AUROC และ calibration ที่เพี้ยนภายใต้ distribution shift จริง",
  "home.how.s4.t": "สาวหาต้นเหตุ",
  "home.how.s4.b": "SHAP วัดว่าแต่ละโมเดลพึ่งกระบวนการวัดแค่ไหน เราโยงการพึ่งกับความพัง — แล้วก็เห็นชัด",
  "home.how.foot": "Sepsis-3 labeling · XGBoost · SHAP (TreeExplainer) · calibration Brier / ECE · ข้อมูลสาธิตสังเคราะห์ — ไม่มีข้อมูลผู้ป่วยจริงออกจากเครื่อง",

  "start.kicker": "เริ่มที่นี่ · ทัวร์ 60 วินาที",
  "start.title": "นี่คืออะไร แบบเข้าใจง่าย",
  "start.lede": "VeritasSepsis คือเครื่องมือที่เตือน sepsis ล่วงหน้า 6 ชั่วโมง — และที่สำคัญกว่าคือพิสูจน์ว่าการเตือนนั้นเชื่อถือได้ไหมเมื่อใช้ที่โรงพยาบาลอื่น นี่คือไอเดียทั้งหมดก่อนคุณจะกดอะไร",
  "start.idea.title": "ไอเดียหลัก",
  "start.idea.body": "ลองนึกถึงนักเรียน 2 คนที่สอบผ่านเหมือนกัน คนแรกเข้าใจเนื้อหา — ไปสอบที่ไหนก็ผ่าน อีกคนแอบจำว่า 'ข้อที่ครูมายืนใกล้ = ข้อสำคัญ' เก่งเฉพาะห้องนั้น พอเปลี่ยนห้องก็ตก AI ทำนาย sepsis ก็เป็นแบบนี้เป๊ะ:",
  "start.idea.honest": "อ่านอาการคนไข้",
  "start.idea.honest.b": "ดูอาการจริง (ไข้ ความดัน ค่าเลือด) ย้ายโรงพยาบาลก็ยังแม่น",
  "start.idea.cheat": "อ่านใบชาร์ต",
  "start.idea.cheat.b": "แอบจับว่าพยาบาลวัดคนไข้ที่ป่วยหนักบ่อยกว่า แล้วใช้สิ่งนั้นแทนอาการจริง เก่งมากในโรงพยาบาลตัวเอง แต่พังที่อื่น เพราะแต่ละที่วัดคนไข้ไม่เหมือนกัน",
  "start.idea.foot": "เว็บนี้สร้างมาเพื่อโชว์ว่า AI แบบที่สองโกงยังไง และทำไมมันอันตรายในการดูแลจริง",
  "start.tour.title": "4 หน้าในเว็บ",
  "start.tour.overview.t": "ภาพรวม (Overview)",
  "start.tour.overview.b": "หน้าปก เล่าว่าโปรเจคคืออะไร พร้อมตัวเลขเด็ด 3 ตัว แค่อ่าน",
  "start.tour.predict.t": "ทำนาย (Predict)",
  "start.tour.predict.b": "ตัวจริงที่ใช้งาน เลือกคนไข้ตัวอย่าง → ได้ความเสี่ยง sepsis ใน 6 ชม. พร้อมเหตุผล และเทียบกับเกณฑ์ที่หมอใช้จริง",
  "start.tour.trust.t": "ความเชื่อถือข้ามรพ.",
  "start.tour.trust.b": "หน้าพิสูจน์ คะแนนที่โรงพยาบาลที่เทรน (MIMIC) เทียบกับที่ใหม่ (eICU) เคียงข้างกัน ยิ่งห่างยิ่งเชื่อถือไม่ได้",
  "start.tour.cheating.t": "AI ที่โกง",
  "start.tour.cheating.b": "ไฮไลต์ สวิตช์เดียว 'อ่านอาการคนไข้' กับ 'อ่านใบชาร์ต' กดแล้วดูคะแนนที่โรงพยาบาลใหม่ร่วงต่อหน้า",
  "start.tour.go": "ไปดู →",
  "start.order.title": "ลำดับที่ควรดู (เวลาพรีเซนต์)",
  "start.order.body": "ภาพรวม → AI ที่โกง (โชว์กลโกง) → ความเชื่อถือข้ามรพ. (พิสูจน์ด้วยกราฟ) → ทำนาย (ของใช้จริง)",
  "start.note.title": "หมายเหตุที่ซื่อสัตย์",
  "start.note.body": "โมเดลและวิธีการจริง 100% (XGBoost จริง, SHAP จริง, ทดสอบข้ามโรงพยาบาลจริง) แต่ข้อมูลตอนนี้เป็นแบบสังเคราะห์ — กำลังรอสิทธิ์เข้าถึง PhysioNet ดังนั้นตัวเลขพิสูจน์ว่าวิธีทำงาน แต่ยังไม่ใช่ผลคลินิกจริง พอได้ข้อมูลจริงจะรัน pipeline เดิมซ้ำ",
  "start.cta.predict": "ลองตัวทำนาย →",
  "start.cta.cheating": "ไปดู AI ที่โกง →",

  "predict.kicker": "หน้า 01 · เตือนล่วงหน้า",
  "predict.title": "ความเสี่ยง sepsis ที่อธิบายได้",
  "predict.lede": "เลือกคนไข้ตัวอย่าง (หรือกรอกค่าเอง) กด Predict แล้วจะได้ความเสี่ยง sepsis ใน 6 ชั่วโมง เหตุผลเบื้องหลัง และการเทียบกับเกณฑ์ข้างเตียง qSOFA กับ NEWS2",
  "predict.step1": "ขั้น 1 · เลือกคนไข้",
  "predict.step2": "ขั้น 2 · ตรวจดูค่า",
  "predict.vitals": "สัญญาณชีพ",
  "predict.labs": "ผลแล็บ",
  "predict.button": "ทำนายความเสี่ยง sepsis 6 ชม. →",
  "predict.scoring": "กำลังประมวล…",
  "predict.status.checking": "กำลังเชื่อมต่อ…",
  "predict.status.online": "โมเดลออนไลน์",
  "predict.status.offline": "ออฟไลน์ · ข้อมูลตัวอย่าง",
  "predict.risk": "ความเสี่ยงที่ทำนาย",
  "predict.risk.tip": "โอกาสเกิด sepsis ภายใน 6 ชั่วโมง",
  "predict.gauge.sub": "ความเสี่ยง sepsis 6 ชม.",
  "predict.why": "ทำไมได้คะแนนนี้",
  "predict.why.body": "แท่ง<r>แดง</r>ดันความเสี่ยงขึ้น <v>เขียว</v>ดันลง ไม่มีอะไรซ่อน — เห็นชัดว่าโมเดลใช้อะไร",
  "predict.vs": "เทียบกับเกณฑ์ข้างเตียง",
  "predict.vs.agree": "โมเดล ({pct}%) กับ qSOFA เห็นตรงกัน — คนไข้รายนี้ต้องเฝ้าระวัง",
  "predict.vs.miss": "qSOFA ได้ {q}/3 (ต่ำกว่าเส้นเตือน) แต่โมเดลเตือนความเสี่ยงแล้ว {pct}% ช่องว่างนี้คือการเตือนล่วงหน้าที่เกณฑ์ข้างเตียงพลาด",
  "predict.alarm": "จะเตือน",
  "predict.noalarm": "จะไม่เตือน",
  "predict.empty.t": "ยังไม่มีการทำนาย",
  "predict.empty.b": "เลือกตัวอย่างด้านบน แล้วกด Predict",
  "predict.offline.bundled": "เซิร์ฟเวอร์โมเดลออฟไลน์ — แสดงตัวอย่างที่บันทึกไว้ เปิดเซิร์ฟเวอร์เพื่อประเมินค่าที่คุณกรอกเองแบบสด",
  "predict.offline.custom": "การประเมินสดต้องใช้เซิร์ฟเวอร์โมเดล ซึ่งตอนนี้ออฟไลน์ เลือกตัวอย่างด้านล่าง หรือเปิดเซิร์ฟเวอร์แล้วลองใหม่",
  "predict.disclaimer": "เครื่องมือช่วยตัดสินใจเท่านั้น — ไม่ใช่การวินิจฉัย เทรนบนข้อมูลสังเคราะห์เพื่อสาธิต",
  "predict.band.high": "เสี่ยงสูง",
  "predict.band.watch": "เริ่มเสี่ยง",
  "predict.band.low": "เสี่ยงต่ำ",
  "case.deteriorating.name": "ทรุดลง — sepsis ระยะแรก",
  "case.deteriorating.desc": "หัวใจเต้นเร็ว ไข้สูง ความดันต่ำ แลคเตทขึ้น เป็นเส้นทางก่อน sepsis แบบคลาสสิก",
  "case.stable.name": "คนไข้อาการคงที่",
  "case.stable.desc": "สัญญาณชีพและแล็บปกติ คาดว่าความเสี่ยงต่ำ",
  "case.occult.name": "อาการแฝง / ก้ำกึ่ง",
  "case.occult.desc": "ผิดปกติเล็กน้อยเท่านั้น — เคสยากที่การเตือนล่วงหน้าสำคัญที่สุด",
  "case.chronic.name": "โรคไตเรื้อรัง (ไม่ใช่ sepsis)",
  "case.chronic.desc": "ครีอะตินีนสูงเรื้อรังแต่อย่างอื่นคงที่ — ไม่ควรเตือนจากอาการจริง",
  "f.heart_rate": "อัตราหัวใจ", "f.resp_rate": "อัตราหายใจ", "f.temperature": "อุณหภูมิ",
  "f.sbp": "ความดันบน", "f.dbp": "ความดันล่าง", "f.map": "ความดันเฉลี่ย", "f.spo2": "SpO₂",
  "f.gcs": "GCS", "f.fio2": "FiO₂", "f.wbc": "เม็ดเลือดขาว", "f.lactate": "แลคเตท",
  "f.creatinine": "ครีอะตินีน", "f.platelet": "เกล็ดเลือด", "f.bilirubin": "บิลิรูบิน",

  "trust.kicker": "หน้า 02 · ความเชื่อถือข้ามรพ.",
  "trust.title": "ย้ายโรงพยาบาลแล้วยังรอดไหม?",
  "trust.lede": "ทุกโมเดลที่นี่เทรนบน <v>MIMIC-IV</v> (โรงพยาบาลเดียว) และทดสอบบน <r>eICU</r> (200+ โรงพยาบาล) ช่องว่างระหว่างสองเส้นคือส่วนที่ย้ายตามไปไม่ได้ — ส่วนที่มองไม่เห็นจากงานวิจัยโรงพยาบาลเดียว",
  "trust.internal": "ภายใน",
  "trust.external": "ภายนอก",
  "trust.horizon": "ช่วงเวลา",
  "trust.horizon.v": "{h} ชม. ก่อนเกิด",
  "trust.prev": "{ds} · ความชุก {p}",
  "trust.prevNote": "ความชุกที่ต่ำกว่าใน eICU ก็เป็น shift อย่างหนึ่ง — ทำให้โมเดลที่มั่นใจทำนายเกินจริง",
  "trust.howread": "แต่ละการ์ดอ่านว่า <v>MIMIC (บ้าน)</v> → <r>eICU (รพ.ใหม่)</r> วางเมาส์ที่ (?) ของแต่ละค่าเพื่อดูคำอธิบายภาษาคน",
  "trust.roc": "การแยกแยะ · ROC",
  "trust.calib": "การปรับเทียบ · reliability",
  "trust.calib.body": "อยู่บนเส้นทแยง = ความน่าจะเป็นซื่อสัตย์ เส้น eICU ที่ต่ำกว่าเส้นทแยงแปลว่าโมเดลทำนายความเสี่ยงเกินจริงที่โรงพยาบาลใหม่ — สิ่งที่ calibration เห็นแต่ AUROC ไม่เห็น",
  "trust.table": "ทั้ง 3 โมเดล เทียบกัน",
  "trust.col.model": "โมเดล",
  "trust.col.auroc": "AUROC ใน→นอก",
  "trust.col.drop": "ตก",
  "trust.col.ece": "ECE ใน→นอก",
  "trust.col.reliance": "พึ่งการวัด",
  "model.physio": "อาการจริง",
  "model.obs": "พฤติกรรมการวัด",
  "model.combined": "รวม A+B",

  "cheat.kicker": "หน้า 03 · เดโมเด็ด",
  "cheat.title.a": "ดู AI",
  "cheat.title.cheat": "โกง",
  "cheat.lede": "งานเดียวกัน โรงพยาบาลที่เทรนเดียวกัน สวิตช์เดียวตัดสินว่าโมเดลดูอะไรได้ — <v>อาการของคนไข้</v> หรือ <r>นิสัยการวัดของโรงพยาบาล</r> แล้วเราส่งทั้งคู่ไปโรงพยาบาลที่ไม่เคยเห็น ลองสลับดู",
  "cheat.hint": "↓ แตะแต่ละด้านเพื่อเปลี่ยนสิ่งที่ AI มองเห็น ↓",
  "cheat.switch.patient": "อ่านอาการคนไข้",
  "cheat.switch.patient.sub": "อาการจริงเท่านั้น",
  "cheat.switch.chart": "อ่านใบชาร์ต",
  "cheat.switch.chart.sub": "กระบวนการวัด",
  "cheat.now.chart": "กำลังแสดง: AI ที่อ่านใบชาร์ต",
  "cheat.now.patient": "กำลังแสดง: AI ที่อ่านอาการคนไข้",
  "cheat.home": "โรงพยาบาลบ้าน",
  "cheat.home.sub": "ที่เทรนมา",
  "cheat.unseen": "ไม่เคยเห็นมาก่อน",
  "cheat.unseen.sub": "200+ โรงพยาบาลที่ต่างกัน",
  "cheat.collapsed": "ร่วง −{drop}%",
  "cheat.coinflip": "แทบไม่ต่างจากการโยนเหรียญกับคนไข้ที่มันต้องช่วยจริง ๆ",
  "cheat.verdict.bad": "คำตัดสิน · เชื่อถือไม่ได้เมื่อย้ายรพ.",
  "cheat.verdict.good": "คำตัดสิน · ใช้ได้ข้ามโรงพยาบาล",
  "cheat.verdict.bad.body": "เก่งในบ้าน พังเมื่อไปที่อื่น มันเรียนรู้ว่าโรงพยาบาลนี้วัดยังไง ไม่ใช่ว่า sepsis หน้าตาเป็นยังไง",
  "cheat.verdict.good.body": "มันรักษาคำพูดที่โรงพยาบาลที่ไม่เคยเห็น มันเรียนรู้ตัวคนไข้ ไม่ใช่เอกสาร",
  "cheat.drop.label": "ความแม่นที่ตกลงที่โรงพยาบาลใหม่",
  "cheat.reliance.title": "มันโกงมากแค่ไหน",
  "cheat.reliance.body": "สัดส่วนการตัดสินใจของโมเดลที่มาจากพฤติกรรมการวัด แทนที่จะเป็นอาการจริง (จาก SHAP)",
  "cheat.reliance.meter": "มาจากพฤติกรรมการวัด",
  "cheat.reliance.left": "อ่านอาการคนไข้",
  "cheat.reliance.right": "อ่านใบชาร์ต",
  "cheat.ece.label": "การเปลี่ยนของ calibration error",
  "cheat.best.label": "ดูดีที่สุดในบ้าน?",
  "cheat.best.yes": "ใช่ — และนั่นคือกับดัก",
  "cheat.best.no": "ไม่ — ถ่อมตัวอย่างซื่อสัตย์",
  "cheat.looks.cheat": "ตัวโกงดูอะไร",
  "cheat.looks.honest": "โมเดลซื่อสัตย์ดูอะไร",
  "cheat.looks.body.cheat": "สัญญาณเด่นตามค่าเฉลี่ย |SHAP| ทั้งหมดเกี่ยวกับการวัด ไม่ใช่ตัวคนไข้",
  "cheat.looks.body.honest": "สัญญาณเด่นตามค่าเฉลี่ย |SHAP| ทั้งหมดเป็นอาการจริง",
  "cheat.tag.process": "การวัด",
  "cheat.tag.physiology": "อาการจริง",
  "cheat.rq4.title": "ทำไมถึงเกิด — กฎเบื้องหลังกลโกง (RQ4)",
  "cheat.rq4.body": "ในทั้ง 3 โมเดล ยิ่งโมเดลพึ่งกระบวนการวัดมาก ยิ่งร่วงหนักเมื่อข้ามโรงพยาบาล ความสัมพันธ์เกือบเป็นเส้นตรงสมบูรณ์",
  "cheat.rq4.corr": "สหสัมพันธ์ r = {r}",
  "cheat.foot": "ข้อมูลสาธิตสังเคราะห์ · การวิเคราะห์เดียวกันรันบน MIMIC-IV ↔ eICU จริงในเครื่อง · เครื่องมือช่วยตัดสินใจ ไม่ใช่การวินิจฉัย",

  "g.auroc": "วัดว่าโมเดลจัดอันดับคนไข้ที่จะเป็น sepsis ไว้เหนือคนที่ไม่เป็นได้ดีแค่ไหน 1.0 = สมบูรณ์แบบ, 0.5 = เดาสุ่ม",
  "g.auprc": "คล้าย AUROC แต่เน้นเคส sepsis ที่พบน้อย ค่าจะตกเมื่อโรคพบน้อยลงในโรงพยาบาลนั้น จึงต้องอ่านคู่กับความชุกของที่นั่นเสมอ",
  "g.ece": "ความน่าจะเป็นซื่อสัตย์แค่ไหน ถ้าบอก 'เสี่ยง 30%' จริง ๆ แล้วคนกลุ่มนั้นเป็น sepsis 30% ไหม ยิ่งต่ำยิ่งดี 0 คือสมบูรณ์แบบ",
  "g.brier": "ความคลาดเคลื่อนรวมของความน่าจะเป็นที่ทำนาย (ยิ่งต่ำยิ่งดี) คะแนนเดียวที่รวมความแม่นกับความซื่อสัตย์",
  "g.reliance": "สัดส่วนการตัดสินใจที่มาจากพฤติกรรมการวัด (วัดบ่อย/ล่าสุดเมื่อไหร่) แทนอาการจริงของคนไข้",
  "g.shap": "การแยกแยะว่าทำไมการทำนายนี้ออกมาแบบนี้ — แต่ละสัญญาณดันความเสี่ยงขึ้นหรือลงมากแค่ไหน",
  "g.drop": "ประสิทธิภาพที่หายไปเมื่อย้ายโมเดลจากโรงพยาบาลที่เทรน (MIMIC-IV) ไปที่ใหม่ (eICU)",
  "g.qsofa": "คะแนนข้างเตียงแบบเร็ว 3 ข้อสำหรับความเสี่ยง sepsis ต้อง ≥2 ถึงจะเตือน มักพลาดเคสระยะแรก/อาการไม่ชัด",
  "g.news2": "คะแนนเตือนล่วงหน้ามาตรฐาน (0+) จากสัญญาณชีพ ยิ่งสูงยิ่งป่วย ≥7 คือเสี่ยงสูง",

  "be.connecting.t": "กำลังเชื่อมต่อเซิร์ฟเวอร์โมเดล…",
  "be.connecting.b": "กำลังตรวจสอบโมเดล sepsis แบบสด ใช้เวลาสักครู่",
  "be.offline.t": "เซิร์ฟเวอร์โมเดลออฟไลน์",
  "be.offline.b": "แดชบอร์ดและตัวอย่างยังใช้ได้จากผลที่บันทึกไว้ การทำนายสดจากค่าใหม่ต้องใช้เซิร์ฟเวอร์",
  "be.offline.startwith": "เปิดด้วยคำสั่ง",
  "be.retry": "ลองใหม่",
  "be.dismiss": "ปิด",
  "be.online.t": "เชื่อมต่อเซิร์ฟเวอร์โมเดลแล้ว",
  "be.online.b": "พร้อมทำนายสด",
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

/** Renders translated copy that contains simple <b>, <v> (veritas), <r> (deceit)
 *  inline tags — used for the lede paragraphs. */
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
      const cls = mode === "v" ? "text-veritas" : mode === "r" ? "text-deceit" : mode === "b" ? "font-medium text-bone italic" : "";
      out.push(cls ? <span key={i} className={cls}>{p}</span> : <span key={i}>{p}</span>);
    }
  });
  return <>{out}</>;
}

export function LanguageToggle() {
  const { lang, setLang } = useLang();
  return (
    <div className="flex items-center rounded-full border border-ink-400/70 bg-ink-700/50 p-0.5 font-mono text-[10px] uppercase tracking-[0.12em]">
      {(["en", "th"] as Lang[]).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={`rounded-full px-2.5 py-1 transition-colors ${lang === l ? "bg-veritas/15 text-veritas" : "text-bone-faint hover:text-bone-dim"}`}
        >
          {l === "en" ? "EN" : "ไทย"}
        </button>
      ))}
    </div>
  );
}
