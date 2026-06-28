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
  "home.h1sep": " — ",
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
  "case.deteriorating.name": "Deteriorating — early sepsis",
  "case.deteriorating.desc": "Tachycardic, febrile, hypotensive, rising lactate. Classic pre-sepsis trajectory.",
  "case.stable.name": "Stable patient",
  "case.stable.desc": "Normal vitals and labs. Low predicted risk expected.",
  "case.occult.name": "Occult / borderline",
  "case.occult.desc": "Subtle derangements only — the hard case where lead-time matters most.",
  "case.chronic.name": "Chronic kidney disease (not septic)",
  "case.chronic.desc": "Persistently high creatinine but otherwise stable — should NOT alarm on physiology.",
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
  "nav.tagline": "พิสูจน์ความน่าเชื่อถือของ AI ทางการแพทย์",
  "nav.start": "เริ่มที่นี่",
  "nav.overview": "ภาพรวม",
  "nav.predict": "ทำนาย",
  "nav.trust": "ความน่าเชื่อถือข้ามรพ.",
  "nav.cheating": "AI ที่โกง",

  "footer.left": "VeritasSepsis · TICTA 2026 · เครื่องมือช่วยตัดสินใจ ไม่ใช่การวินิจฉัย",
  "footer.right": "MIMIC-IV ↔ eICU · ข้อมูลสาธิตสังเคราะห์ · ไม่มีข้อมูลผู้ป่วยจริง",

  "home.badge": "TICTA 2026 · AI ทางการแพทย์ที่อธิบายได้",
  "home.h1a": "โมเดลกำลังอ่าน",
  "home.h1patient": "อาการคนไข้",
  "home.h1sep": " ",
  "home.h1b": "หรือแค่อ่าน",
  "home.h1chart": "ใบชาร์ต",
  "home.lede": "โมเดลทำนาย sepsis ได้แม่นเพราะแอบเรียนรู้ว่า <b>คนไข้ถูกวัดบ่อยแค่ไหน</b> ซึ่งเป็นแค่ธรรมเนียมการบันทึกของแต่ละโรงพยาบาล ไม่ใช่อาการจริงของคนไข้ มันเลยดูเก่งมากในโรงพยาบาลตัวเอง แต่พังทันทีที่ย้ายที่ VeritasSepsis ทำนาย sepsis ล่วงหน้า 6 ชั่วโมง อธิบายได้ทุกการเตือน และ <v>พิสูจน์ว่าจริง ๆ แล้วคุณกำลังใช้โมเดลแบบไหนอยู่</v>",
  "home.tryLive": "ลองทำนายแบบสด →",
  "home.seeCheat": "ดู AI ที่โกง",
  "home.card1.kicker": "โมเดลซื่อสัตย์",
  "home.card1.unit": "AUROC ที่โรงพยาบาลใหม่",
  "home.card1.sub": "ตกแค่ −{drop}% จากบ้าน เพราะอ่านอาการจริง ย้ายที่ก็ยังแม่น",
  "home.card2.kicker": "โมเดลที่โกง",
  "home.card2.unit": "AUROC ร่วงตอนย้ายรพ.",
  "home.card2.sub": "ดูดีที่สุดตอนอยู่บ้าน ({int}) แต่แย่ที่สุดบน eICU ({ext}) เพราะมันอ่านพฤติกรรมการวัด",
  "home.card3.kicker": "ความเชื่อมโยง (RQ4)",
  "home.card3.unit": "ยิ่งพึ่งการวัด ยิ่งร่วง",
  "home.card3.sub": "ยิ่งโมเดลพึ่งพาพฤติกรรมการวัดมากเท่าไหร่ ก็ยิ่งร่วงหนักเมื่อย้ายโรงพยาบาล",
  "home.pillar1.title": "เตือนล่วงหน้า อธิบายได้",
  "home.pillar1.body": "กรอกสัญญาณชีพและค่าแล็บของคนไข้ แล้วรับความเสี่ยง sepsis ใน 6 ชม. พร้อมเหตุผลประกอบ (SHAP) และเทียบกับ qSOFA และ NEWS2 ที่มักพลาดเคสอาการไม่ชัด",
  "home.pillar1.cta": "ไปหน้าทำนาย",
  "home.pillar2.title": "ความน่าเชื่อถือข้ามโรงพยาบาล",
  "home.pillar2.body": "วาง MIMIC-IV เทียบกับ eICU ดูว่า AUROC, AUPRC และ calibration ขยับแค่ไหนเมื่อโมเดลออกจากโรงพยาบาลที่เทรนมา นี่คือคำถามที่หน่วยงานกำกับถามจริง",
  "home.pillar2.cta": "เปิดแดชบอร์ด",
  "home.pillar3.title": "AI ที่โกง",
  "home.pillar3.body": "สวิตช์เดียว สลับระหว่าง 'อ่านอาการคนไข้' กับ 'อ่านใบชาร์ต' ดูความแม่นที่ยังอยู่คงที่ หรือร่วงต่อหน้า 30 วินาทีที่ชัดที่สุดของทั้งโปรเจค",
  "home.pillar3.cta": "เล่นเดโม",
  "home.pillar.killer": "ฟีเจอร์เด็ด",
  "home.how.title": "วิธีพิสูจน์ทำงานยังไง",
  "home.how.s1.t": "แยกฟีเจอร์",
  "home.how.s1.b": "กลุ่ม A คืออาการจริง (สัญญาณชีพ, ค่าแล็บ) กลุ่ม B คือกระบวนการวัด (วัดบ่อยแค่ไหน ครั้งล่าสุดเมื่อไหร่ วัดหรือเปล่า)",
  "home.how.s2.t": "เทรน 3 โมเดล",
  "home.how.s2.b": "A อย่างเดียว, B อย่างเดียว, และ A+B บน MIMIC-IV แต่ละตัวบอกเล่าต่างกันว่าโมเดลเรียนรู้อะไรไป",
  "home.how.s3.t": "ย้ายโรงพยาบาล",
  "home.how.s3.b": "เอาไปทดสอบบน eICU (200+ แห่ง) วัดว่า AUROC ตกลงแค่ไหน และ calibration เพี้ยนแค่ไหนเมื่อเจอข้อมูลจากที่ที่ต่างออกไป",
  "home.how.s4.t": "สาวหาต้นเหตุ",
  "home.how.s4.b": "ใช้ SHAP วัดว่าแต่ละโมเดลพึ่งกระบวนการวัดมากแค่ไหน แล้วโยงค่าการพึ่งนั้นเข้ากับความร่วง ก็เห็นความจริงทันที",
  "home.how.foot": "Sepsis-3 labeling · XGBoost · SHAP (TreeExplainer) · calibration ด้วย Brier / ECE · ข้อมูลสาธิตสังเคราะห์ ไม่มีข้อมูลผู้ป่วยจริงออกจากเครื่อง",

  "start.kicker": "เริ่มที่นี่ · ทัวร์ 60 วินาที",
  "start.title": "เว็บนี้คืออะไร แบบเข้าใจง่าย",
  "start.lede": "VeritasSepsis เป็นเครื่องมือเตือน sepsis ล่วงหน้า 6 ชั่วโมง และที่สำคัญกว่านั้นคือพิสูจน์ว่าการเตือนนั้นยังเชื่อถือได้ไหมเมื่อเอาไปใช้ที่โรงพยาบาลอื่น นี่คือไอเดียทั้งหมด อ่านก่อนแล้วค่อยกดเข้าไปดู",
  "start.idea.title": "ไอเดียหลัก",
  "start.idea.body": "ลองนึกถึงนักเรียนสองคนที่สอบผ่านเหมือนกัน คนแรกเข้าใจเนื้อหาจริง ไปสอบที่ไหนก็ผ่าน อีกคนแค่จำว่า 'ข้อที่ครูเดินมายืนใกล้คือข้อสำคัญ' เลยเก่งเฉพาะในห้องนั้น พอย้ายห้องก็สอบตก AI ทำนาย sepsis ก็เป็นแบบนี้เป๊ะ:",
  "start.idea.honest": "อ่านอาการคนไข้",
  "start.idea.honest.b": "ดูจากอาการจริง (ไข้ ความดัน ค่าเลือด) ย้ายโรงพยาบาลไปก็ยังแม่น",
  "start.idea.cheat": "อ่านใบชาร์ต",
  "start.idea.cheat.b": "แอบจับว่าพยาบาลมักวัดคนไข้ที่อาการหนักบ่อยกว่า แล้วเอาจังหวะการวัดนั้นมาทายแทนอาการจริง เก่งมากในโรงพยาบาลตัวเอง แต่พอย้ายที่ก็พัง เพราะแต่ละที่วัดคนไข้ไม่เหมือนกัน",
  "start.idea.foot": "เว็บนี้ทำขึ้นเพื่อให้เห็นชัด ๆ ว่า AI แบบที่สองโกงยังไง และทำไมถึงอันตรายเวลาใช้งานจริง",
  "start.tour.title": "4 หน้าในเว็บ",
  "start.tour.overview.t": "ภาพรวม (Overview)",
  "start.tour.overview.b": "หน้าปก เล่าว่าโปรเจคนี้คืออะไร พร้อมตัวเลขเด่น 3 ตัว แค่อ่านผ่าน ๆ",
  "start.tour.predict.t": "ทำนาย (Predict)",
  "start.tour.predict.b": "ตัวที่ใช้งานจริง เลือกคนไข้ตัวอย่าง แล้วได้ความเสี่ยง sepsis ใน 6 ชม. พร้อมเหตุผล และเทียบกับเกณฑ์ที่หมอใช้จริง",
  "start.tour.trust.t": "ความน่าเชื่อถือข้ามรพ.",
  "start.tour.trust.b": "หน้าพิสูจน์ เอาคะแนนที่โรงพยาบาลที่เทรน (MIMIC) มาเทียบกับโรงพยาบาลใหม่ (eICU) เคียงข้างกัน ยิ่งห่างก็ยิ่งเชื่อถือไม่ได้",
  "start.tour.cheating.t": "AI ที่โกง",
  "start.tour.cheating.b": "ไฮไลต์ของงาน สวิตช์เดียวสลับ 'อ่านอาการคนไข้' กับ 'อ่านใบชาร์ต' กดแล้วดูคะแนนที่โรงพยาบาลใหม่ร่วงลงต่อหน้า",
  "start.tour.go": "ไปดู →",
  "start.order.title": "ลำดับที่ควรดู (ตอนพรีเซนต์)",
  "start.order.body": "ภาพรวม → AI ที่โกง (โชว์กลโกง) → ความน่าเชื่อถือข้ามรพ. (พิสูจน์ด้วยกราฟ) → ทำนาย (ของใช้จริง)",
  "start.note.title": "หมายเหตุตามตรง",
  "start.note.body": "โมเดลและวิธีการเป็นของจริง 100% (XGBoost จริง, SHAP จริง, ทดสอบข้ามโรงพยาบาลจริง) แต่ตอนนี้ยังใช้ข้อมูลสังเคราะห์อยู่ เพราะกำลังรอสิทธิ์เข้าถึง PhysioNet ตัวเลขจึงเป็นการพิสูจน์ว่าวิธีนี้ใช้ได้ ยังไม่ใช่ผลทางคลินิกจริง พอได้ข้อมูลจริงก็รัน pipeline เดิมซ้ำได้เลย",
  "start.cta.predict": "ลองตัวทำนาย →",
  "start.cta.cheating": "ไปดู AI ที่โกง →",

  "predict.kicker": "หน้า 01 · เตือนล่วงหน้า",
  "predict.title": "ความเสี่ยง sepsis ที่อธิบายได้",
  "predict.lede": "เลือกคนไข้ตัวอย่าง (หรือกรอกค่าเอง) แล้วกด Predict ระบบจะบอกความเสี่ยง sepsis ใน 6 ชั่วโมง พร้อมเหตุผลเบื้องหลัง และเทียบกับเกณฑ์ข้างเตียงอย่าง qSOFA กับ NEWS2 ให้ดู",
  "predict.step1": "ขั้นที่ 1 · เลือกคนไข้",
  "predict.step2": "ขั้นที่ 2 · ตรวจดูค่า",
  "predict.vitals": "สัญญาณชีพ",
  "predict.labs": "ผลแล็บ",
  "predict.button": "ทำนายความเสี่ยง sepsis ใน 6 ชม. →",
  "predict.scoring": "กำลังประมวลผล…",
  "predict.status.checking": "กำลังเชื่อมต่อ…",
  "predict.status.online": "โมเดลพร้อมใช้งาน",
  "predict.status.offline": "ออฟไลน์ · ใช้ข้อมูลตัวอย่าง",
  "predict.risk": "ความเสี่ยงที่ทำนายได้",
  "predict.risk.tip": "โอกาสที่จะเกิด sepsis ภายใน 6 ชั่วโมง",
  "predict.gauge.sub": "ความเสี่ยง sepsis ใน 6 ชม.",
  "predict.why": "ทำไมถึงได้คะแนนนี้",
  "predict.why.body": "แท่ง<r>แดง</r>ดันความเสี่ยงให้สูงขึ้น <v>เขียว</v>ดึงให้ต่ำลง ไม่มีอะไรซ่อนไว้ เห็นชัดว่าโมเดลใช้อะไรบ้าง",
  "predict.vs": "เทียบกับเกณฑ์ข้างเตียง",
  "predict.vs.agree": "ทั้งโมเดล ({pct}%) และ qSOFA เห็นตรงกันว่าคนไข้รายนี้ต้องเฝ้าระวัง",
  "predict.vs.miss": "qSOFA ได้แค่ {q}/3 (ต่ำกว่าเส้นเตือน) แต่โมเดลเตือนความเสี่ยงไว้แล้วถึง {pct}% ช่องว่างตรงนี้แหละคือการเตือนล่วงหน้าที่เกณฑ์ข้างเตียงมองไม่เห็น",
  "predict.alarm": "จะเตือน",
  "predict.noalarm": "จะไม่เตือน",
  "predict.empty.t": "ยังไม่มีผลทำนาย",
  "predict.empty.b": "เลือกตัวอย่างด้านบน แล้วกด Predict",
  "predict.offline.bundled": "เซิร์ฟเวอร์โมเดลออฟไลน์อยู่ ตอนนี้แสดงผลตัวอย่างที่บันทึกไว้ ถ้าอยากให้ประเมินค่าที่กรอกเองแบบสด ต้องเปิดเซิร์ฟเวอร์ก่อน",
  "predict.offline.custom": "การประเมินแบบสดต้องใช้เซิร์ฟเวอร์โมเดล ซึ่งตอนนี้ออฟไลน์อยู่ ลองเลือกตัวอย่างด้านล่าง หรือเปิดเซิร์ฟเวอร์แล้วลองใหม่",
  "predict.disclaimer": "เป็นเครื่องมือช่วยตัดสินใจเท่านั้น ไม่ใช่การวินิจฉัย เทรนบนข้อมูลสังเคราะห์เพื่อการสาธิต",
  "predict.band.high": "เสี่ยงสูง",
  "predict.band.watch": "เริ่มเสี่ยง",
  "predict.band.low": "เสี่ยงต่ำ",
  "case.deteriorating.name": "อาการทรุด · sepsis ระยะแรก",
  "case.deteriorating.desc": "หัวใจเต้นเร็ว ไข้สูง ความดันตก แลคเตทพุ่ง เป็นรูปแบบก่อนเข้าสู่ sepsis แบบคลาสสิก",
  "case.stable.name": "คนไข้อาการคงที่",
  "case.stable.desc": "สัญญาณชีพและผลแล็บปกติ คาดว่าความเสี่ยงต่ำ",
  "case.occult.name": "อาการแฝง / ก้ำกึ่ง",
  "case.occult.desc": "ผิดปกติเพียงเล็กน้อย เป็นเคสยากที่การเตือนล่วงหน้าสำคัญที่สุด",
  "case.chronic.name": "โรคไตเรื้อรัง (ไม่ใช่ sepsis)",
  "case.chronic.desc": "ครีอะตินีนสูงเรื้อรัง แต่อย่างอื่นปกติดี ไม่ควรเตือนถ้าดูจากอาการจริง",
  "f.heart_rate": "อัตราหัวใจ", "f.resp_rate": "อัตราหายใจ", "f.temperature": "อุณหภูมิ",
  "f.sbp": "ความดันบน", "f.dbp": "ความดันล่าง", "f.map": "ความดันเฉลี่ย", "f.spo2": "SpO₂",
  "f.gcs": "GCS", "f.fio2": "FiO₂", "f.wbc": "เม็ดเลือดขาว", "f.lactate": "แลคเตท",
  "f.creatinine": "ครีอะตินีน", "f.platelet": "เกล็ดเลือด", "f.bilirubin": "บิลิรูบิน",

  "trust.kicker": "หน้า 02 · ความน่าเชื่อถือข้ามรพ.",
  "trust.title": "ย้ายโรงพยาบาลแล้วยังรอดไหม?",
  "trust.lede": "ทุกโมเดลในหน้านี้เทรนบน <v>MIMIC-IV</v> (โรงพยาบาลเดียว) แล้วเอาไปทดสอบบน <r>eICU</r> (200+ โรงพยาบาล) ช่องว่างระหว่างเส้นสองเส้นคือส่วนที่ย้ายตามไปไม่ได้ ส่วนที่งานวิจัยจากโรงพยาบาลเดียวมองไม่เห็น",
  "trust.internal": "ภายใน",
  "trust.external": "ภายนอก",
  "trust.horizon": "ช่วงเวลา",
  "trust.horizon.v": "{h} ชม. ก่อนเกิด",
  "trust.prev": "{ds} · ความชุก {p}",
  "trust.prevNote": "ความชุกที่ต่ำกว่าใน eICU ก็เป็นความต่างอย่างหนึ่ง ที่ทำให้โมเดลซึ่งมั่นใจเกินไปทำนายเกินจริง",
  "trust.howread": "แต่ละการ์ดอ่านจากซ้ายไปขวาว่า <v>MIMIC (บ้าน)</v> → <r>eICU (รพ.ใหม่)</r> ชี้ที่ปุ่ม (?) ของแต่ละค่าเพื่อดูคำอธิบายแบบเข้าใจง่าย",
  "trust.roc": "ความสามารถแยกแยะ · ROC",
  "trust.calib": "การปรับเทียบ · reliability",
  "trust.calib.body": "ถ้าจุดอยู่บนเส้นทแยง แปลว่าความน่าจะเป็นตรงกับความจริง เส้น eICU ที่ตกลงไปต่ำกว่าเส้นทแยงแปลว่าโมเดลทำนายความเสี่ยงเกินจริงที่โรงพยาบาลใหม่ ซึ่งเป็นสิ่งที่ calibration จับได้ แต่ AUROC มองไม่เห็น",
  "trust.table": "เทียบทั้ง 3 โมเดล",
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
  "cheat.lede": "งานเดียวกัน โรงพยาบาลที่เทรนก็ที่เดียวกัน ต่างกันแค่สวิตช์เดียวที่กำหนดว่าโมเดลมองอะไรได้บ้าง ระหว่าง <v>อาการของคนไข้</v> กับ <r>ธรรมเนียมการวัดของโรงพยาบาล</r> แล้วเราส่งทั้งคู่ไปเจอโรงพยาบาลที่ไม่เคยเห็นมาก่อน ลองสลับดู",
  "cheat.hint": "↓ แตะแต่ละฝั่งเพื่อเปลี่ยนสิ่งที่ AI มองเห็น ↓",
  "cheat.switch.patient": "อ่านอาการคนไข้",
  "cheat.switch.patient.sub": "ดูอาการจริงเท่านั้น",
  "cheat.switch.chart": "อ่านใบชาร์ต",
  "cheat.switch.chart.sub": "ดูกระบวนการวัด",
  "cheat.now.chart": "กำลังแสดง: AI ที่อ่านใบชาร์ต",
  "cheat.now.patient": "กำลังแสดง: AI ที่อ่านอาการคนไข้",
  "cheat.home": "โรงพยาบาลบ้าน",
  "cheat.home.sub": "ที่ใช้เทรนมา",
  "cheat.unseen": "ไม่เคยเห็นมาก่อน",
  "cheat.unseen.sub": "200+ โรงพยาบาลที่ต่างกันออกไป",
  "cheat.collapsed": "ร่วง −{drop}%",
  "cheat.coinflip": "แทบไม่ต่างจากการเดาสุ่ม ทั้งที่เป็นคนไข้ที่มันควรจะช่วยได้จริง ๆ",
  "cheat.verdict.bad": "สรุป · เชื่อถือไม่ได้เมื่อย้ายโรงพยาบาล",
  "cheat.verdict.good": "สรุป · ใช้ได้ข้ามโรงพยาบาล",
  "cheat.verdict.bad.body": "เก่งตอนอยู่บ้าน แต่พังเมื่อออกไปข้างนอก เพราะมันเรียนรู้แค่ว่าโรงพยาบาลนี้วัดคนไข้ยังไง ไม่ได้เรียนว่า sepsis หน้าตาเป็นแบบไหน",
  "cheat.verdict.good.body": "ไปอยู่โรงพยาบาลที่ไม่เคยเห็นก็ยังทำได้ดีเหมือนเดิม เพราะมันเรียนรู้ที่ตัวคนไข้ ไม่ใช่ที่เอกสาร",
  "cheat.drop.label": "ความแม่นที่ตกลงเมื่อไปโรงพยาบาลใหม่",
  "cheat.reliance.title": "มันโกงมากแค่ไหน",
  "cheat.reliance.body": "สัดส่วนการตัดสินใจของโมเดลที่มาจากพฤติกรรมการวัด แทนที่จะมาจากอาการจริง (คำนวณจาก SHAP)",
  "cheat.reliance.meter": "มาจากพฤติกรรมการวัด",
  "cheat.reliance.left": "อ่านอาการคนไข้",
  "cheat.reliance.right": "อ่านใบชาร์ต",
  "cheat.ece.label": "ค่า calibration error ที่เปลี่ยนไป",
  "cheat.best.label": "ดูดีที่สุดตอนอยู่บ้านไหม?",
  "cheat.best.yes": "ใช่ และนั่นแหละคือกับดัก",
  "cheat.best.no": "ไม่ ถ่อมตัวแต่ซื่อตรง",
  "cheat.looks.cheat": "ตัวโกงดูจากอะไร",
  "cheat.looks.honest": "โมเดลซื่อสัตย์ดูจากอะไร",
  "cheat.looks.body.cheat": "สัญญาณเด่นเรียงตามค่าเฉลี่ย |SHAP| ทุกตัวเป็นเรื่องของการวัด ไม่ใช่ตัวคนไข้",
  "cheat.looks.body.honest": "สัญญาณเด่นเรียงตามค่าเฉลี่ย |SHAP| ทุกตัวเป็นอาการจริงของคนไข้",
  "cheat.tag.process": "การวัด",
  "cheat.tag.physiology": "อาการจริง",
  "cheat.rq4.title": "ทำไมถึงเป็นแบบนี้ · กฎเบื้องหลังกลโกง (RQ4)",
  "cheat.rq4.body": "ในทั้ง 3 โมเดล ยิ่งโมเดลพึ่งกระบวนการวัดมากเท่าไหร่ ก็ยิ่งร่วงหนักเมื่อย้ายโรงพยาบาล ความสัมพันธ์แทบจะเป็นเส้นตรงเป๊ะ",
  "cheat.rq4.corr": "สหสัมพันธ์ r = {r}",
  "cheat.foot": "ข้อมูลสาธิตสังเคราะห์ · การวิเคราะห์ชุดเดียวกันรันบน MIMIC-IV ↔ eICU ของจริงในเครื่อง · เป็นเครื่องมือช่วยตัดสินใจ ไม่ใช่การวินิจฉัย",

  "g.auroc": "วัดว่าโมเดลจัดอันดับคนไข้ที่จะเป็น sepsis ให้อยู่เหนือคนที่ไม่เป็นได้ดีแค่ไหน 1.0 คือสมบูรณ์แบบ 0.5 คือเดาสุ่ม",
  "g.auprc": "คล้าย AUROC แต่เน้นที่เคส sepsis ซึ่งพบไม่บ่อย ค่าจะตกลงเมื่อโรคพบน้อยลงในโรงพยาบาลนั้น จึงต้องดูคู่กับความชุกของที่นั่นเสมอ",
  "g.ece": "ดูว่าความน่าจะเป็นตรงกับความจริงแค่ไหน ถ้าบอกว่า 'เสี่ยง 30%' แล้วคนกลุ่มนั้นเป็น sepsis จริง 30% ไหม ยิ่งต่ำยิ่งดี 0 คือสมบูรณ์แบบ",
  "g.brier": "ค่าความคลาดเคลื่อนรวมของความน่าจะเป็นที่ทำนาย (ยิ่งต่ำยิ่งดี) เป็นคะแนนเดียวที่รวมทั้งความแม่นและความตรงไว้ด้วยกัน",
  "g.reliance": "สัดส่วนการตัดสินใจที่มาจากพฤติกรรมการวัด (วัดบ่อยแค่ไหน ครั้งล่าสุดเมื่อไหร่) แทนที่จะมาจากอาการจริงของคนไข้",
  "g.shap": "การแจกแจงว่าทำไมผลทำนายถึงออกมาแบบนี้ แต่ละสัญญาณดันความเสี่ยงขึ้นหรือลงมากแค่ไหน",
  "g.drop": "ประสิทธิภาพที่หายไปเมื่อย้ายโมเดลจากโรงพยาบาลที่เทรน (MIMIC-IV) ไปยังที่ใหม่ (eICU)",
  "g.qsofa": "คะแนนข้างเตียงแบบเร็ว 3 ข้อสำหรับความเสี่ยง sepsis ต้องได้ตั้งแต่ 2 ขึ้นไปถึงจะเตือน เลยมักพลาดเคสระยะแรกหรืออาการไม่ชัด",
  "g.news2": "คะแนนเตือนล่วงหน้ามาตรฐาน (เริ่มจาก 0) คำนวณจากสัญญาณชีพ ยิ่งสูงยิ่งอาการหนัก ตั้งแต่ 7 ขึ้นไปถือว่าเสี่ยงสูง",

  "be.connecting.t": "กำลังเชื่อมต่อเซิร์ฟเวอร์โมเดล…",
  "be.connecting.b": "กำลังตรวจสอบโมเดล sepsis แบบสด ใช้เวลาสักครู่",
  "be.offline.t": "เซิร์ฟเวอร์โมเดลออฟไลน์อยู่",
  "be.offline.b": "แดชบอร์ดและตัวอย่างยังดูได้จากผลที่บันทึกไว้ แต่การทำนายสดจากค่าใหม่ต้องเปิดเซิร์ฟเวอร์ก่อน",
  "be.offline.startwith": "เปิดด้วยคำสั่ง",
  "be.retry": "ลองใหม่",
  "be.dismiss": "ปิด",
  "be.online.t": "เชื่อมต่อเซิร์ฟเวอร์โมเดลแล้ว",
  "be.online.b": "พร้อมทำนายแบบสดแล้ว",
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
