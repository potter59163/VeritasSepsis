// Chapter 4 (ผลการดำเนินงาน), generated from the aggregate results file that
// research/export_real_results.py writes (real_validation.json).
//
// Every number in this chapter is read from that file at build time; nothing is typed in by
// hand. With no results file (R = null) the chapter keeps its full layout, but every cell and
// sentence that needs a number is a highlighted placeholder. The text only describes results
// (the guide puts interpretation in chapter 5), and follows the order of the four objectives.
//
// Block shapes added for this chapter (rendered by build.js):
//   ["table",  { caption, head: [..], rows: [[..]], widths: [..], note }]
//   ["figure", { caption, path }]        path = PNG made by figures.py, or null for a placeholder
module.exports = (R, { figurePath = null, note = null } = {}) => {
  const P = "⟦…⟧";
  const has = (x) => x !== undefined && x !== null && !(typeof x === "number" && Number.isNaN(x));
  const f3 = (x) => (has(x) ? x.toFixed(3) : P);
  const pct = (x, d = 1) => (has(x) ? (x * 100).toFixed(d) : P);
  const n0 = (x) => (has(x) ? Math.round(x).toLocaleString("en-US") : P);
  const relDrop = (a, b) => (has(a) && has(b) && a ? (a - b) / a : null);

  const MODELS = [
    ["physio_only", "ค่าทางสรีรวิทยา"],
    ["obsproc_only", "ลักษณะเชิงกระบวนการสังเกต"],
    ["combined", "ทั้งสองกลุ่มร่วมกัน"],
  ];
  const BASE = [["qsofa", "qSOFA"], ["news2", "NEWS2"]];
  const m = (k) => (R && R.models && R.models[k]) || {};
  const b = (k) => (R && R.baselines && R.baselines[k]) || {};
  const meta = (R && R.meta) || {};
  const coh = (R && R.cohort) || {};

  let tableNo = 0;
  // With a results file, a row whose every value is missing from that file is left out
  // instead of being printed as placeholders.
  const table = (caption, head, rows, widths, tnote) => ["table", {
    caption: `ตารางที่ 4.${++tableNo}`, title: caption, head, widths, note: tnote,
    rows: R ? rows.filter((r) => r.slice(1).some((c) => c !== P)) : rows,
  }];
  const ref = () => `ตารางที่ 4.${tableNo + 1}`;
  const say = (text, placeholder) => ["p", R ? text() : `⟦${placeholder}⟧`];

  const VAR = {
    heart_rate: "อัตราการเต้นของหัวใจ", resp_rate: "อัตราการหายใจ", temperature: "อุณหภูมิร่างกาย",
    sbp: "ความดันโลหิตซิสโตลิก", dbp: "ความดันโลหิตไดแอสโตลิก", map: "ความดันเลือดแดงเฉลี่ย",
    spo2: "ความอิ่มตัวของออกซิเจน", wbc: "จำนวนเม็ดเลือดขาว", lactate: "แลคเตท",
    creatinine: "ครีแอตินิน", platelet: "เกล็ดเลือด", bilirubin: "บิลิรูบิน",
  };
  const AGG = {
    last: "ค่าล่าสุด", mean: "ค่าเฉลี่ย", max: "ค่าสูงสุด", min: "ค่าต่ำสุด",
    count: "จำนวนครั้งที่วัด", interval: "เวลาตั้งแต่การวัดครั้งล่าสุด", missing: "การขาดหายของค่า",
  };
  const featureName = (f) => {
    const [, v, a] = String(f).split("__");
    return v && a ? `${VAR[v] || v} (${AGG[a] || a})` : String(f);
  };

  const out = [];
  out.push(["p", "บทนี้นำเสนอผลการดำเนินงานเรียงตามวัตถุประสงค์ทั้ง 4 ข้อ ค่าทุกค่าเป็นค่าสถิติรวมที่คำนวณจากข้อมูลที่ลบข้อมูลระบุตัวตนแล้ว โดยไม่มีข้อมูลผู้ป่วยรายบุคคลปรากฏในรายงาน ผลในหัวข้อ 4.2 และ 4.3 วัดจากชุดทดสอบภายในของฐานข้อมูล MIMIC-IV ส่วนหัวข้อ 4.4 และ 4.5 เปรียบเทียบผลระหว่างชุดทดสอบภายในกับฐานข้อมูล eICU"]);
  if (R && note) out.push(["p", note]);

  // ---------------------------------------------------------------- 4.1 cohort
  out.push(["h2", "4.1 ลักษณะของกลุ่มตัวอย่าง"]);
  const ci = coh.internal || {}, ce = coh.external || {};
  const nStaysI = ci.n_stays ?? meta.n_internal_stays, nStaysE = ce.n_stays ?? meta.n_external_stays;
  const septic = (c, n) => (has(c.n_septic_stays) ? `${n0(c.n_septic_stays)} (${pct(c.n_septic_stays / n)})` : P);
  out.push(say(() => {
    const parts = [`กลุ่มตัวอย่างจากฐานข้อมูล MIMIC-IV มีการเข้ารับการรักษาในหอผู้ป่วยวิกฤต ${n0(nStaysI)} ครั้ง`];
    if (has(ci.n_patients)) parts[0] += ` จากผู้ป่วย ${n0(ci.n_patients)} ราย`;
    parts.push(`และจากฐานข้อมูล eICU ${n0(nStaysE)} ครั้ง${has(ce.n_patients) ? ` จากผู้ป่วย ${n0(ce.n_patients)} ราย` : ""}`);
    let s = parts.join(" ");
    if (has(ci.n_septic_stays) && has(ce.n_septic_stays)) s += ` โดยเกิดภาวะติดเชื้อในกระแสเลือดตามเกณฑ์ Sepsis-3 ร้อยละ ${pct(ci.n_septic_stays / nStaysI)} และร้อยละ ${pct(ce.n_septic_stays / nStaysE)} ตามลำดับ`;
    s += ` ชุดทดสอบภายในมีจุดทำนาย ${n0(m("combined").internal?.n)} จุด ซึ่งร้อยละ ${pct(meta.internal_prevalence, 2)} เกิดภาวะภายใน 6 ชั่วโมงถัดไป ส่วนฐานข้อมูล eICU มีจุดทำนาย ${n0(m("combined").external?.n)} จุด ร้อยละ ${pct(meta.external_prevalence, 2)} ดัง${ref()}`;
    return s;
  }, "บรรยายจำนวนการเข้ารับการรักษา จำนวนผู้ป่วย และสัดส่วนผู้เกิดภาวะของแต่ละฐานข้อมูล แล้วอ้างถึงตารางที่ 4.1"));
  out.push(table("ลักษณะของกลุ่มตัวอย่างจำแนกตามฐานข้อมูล", ["รายการ", "MIMIC-IV", "eICU"], [
    ["การเข้ารับการรักษาในหอผู้ป่วยวิกฤต (ครั้ง)", n0(nStaysI), n0(nStaysE)],
    ["ผู้ป่วย (ราย)", n0(ci.n_patients), n0(ce.n_patients)],
    ["การเข้ารับการรักษาที่เกิดภาวะ Sepsis-3 (ครั้ง (ร้อยละ))", septic(ci, nStaysI), septic(ce, nStaysE)],
    ["จุดทำนายในชุดทดสอบ (จุด)", n0(m("combined").internal?.n), n0(m("combined").external?.n)],
    ["จุดทำนายที่เกิดภาวะภายใน 6 ชั่วโมง (ร้อยละ)", pct(meta.internal_prevalence, 2), pct(meta.external_prevalence, 2)],
  ], [4306, 2000, 2000], "จุดทำนายของ MIMIC-IV นับเฉพาะชุดทดสอบภายใน ส่วน eICU ใช้ทั้งฐานข้อมูลเป็นชุดทดสอบข้ามโรงพยาบาล"));

  const imp = meta.phys_imputed_fraction;
  if (!R || imp) {
    const vars = imp ? Object.keys(imp.internal || imp) : Object.keys(VAR);
    out.push(say(() => {
      const ii = imp.internal || {}, ee = imp.external || {};
      const top = (o) => Object.entries(o).sort((a, b2) => b2[1] - a[1])[0];
      const [vi, fi] = top(ii), [ve, fe] = top(ee);
      return `สัดส่วนจุดทำนายที่ยังไม่เคยมีการวัดค่าทางสรีรวิทยาแต่ละตัว และต้องเติมด้วยค่ามัธยฐานของชุดข้อมูลฝึก สูงสุดที่${VAR[vi] || vi} (ร้อยละ ${pct(fi)}) ในฐานข้อมูล MIMIC-IV และที่${VAR[ve] || ve} (ร้อยละ ${pct(fe)}) ในฐานข้อมูล eICU ดัง${ref()}`;
    }, "บรรยายสัดส่วนข้อมูลที่ต้องเติมค่าของตัวแปรแต่ละตัว แล้วอ้างถึงตารางที่ 4.2"));
    out.push(table("สัดส่วนจุดทำนายที่ต้องเติมค่าทางสรีรวิทยา (ร้อยละ)", ["ตัวแปร", "MIMIC-IV", "eICU"],
      vars.map((v) => [VAR[v] || v, imp ? pct((imp.internal || {})[v]) : P, imp ? pct((imp.external || {})[v]) : P]),
      [4306, 2000, 2000], null));
  }

  // ---------------------------------------------------------------- 4.2 performance vs baselines
  out.push(["h2", "4.2 ประสิทธิภาพของโมเดลเทียบกับเกณฑ์ทางคลินิก"]);
  out.push(say(() => {
    const ranked = MODELS.map(([k, l]) => [l, m(k).internal?.auroc, m(k).internal?.auprc]).sort((a, c) => c[1] - a[1]);
    return `ในชุดทดสอบภายใน โมเดลชุดตัวแปร${ranked[0][0]}ให้ค่า AUROC สูงสุดที่ ${f3(ranked[0][1])} และค่า AUPRC ${f3(ranked[0][2])} รองลงมาคือชุดตัวแปร${ranked[1][0]} (AUROC ${f3(ranked[1][1])}) และชุดตัวแปร${ranked[2][0]} (AUROC ${f3(ranked[2][1])}) ส่วนเกณฑ์ qSOFA และ NEWS2 ให้ค่า AUROC ${f3(b("qsofa").internal?.auroc)} และ ${f3(b("news2").internal?.auroc)} ตามลำดับ ดัง${ref()}`;
  }, "บรรยายค่า AUROC และ AUPRC ของโมเดลทั้ง 3 ชุดตัวแปรเทียบกับ qSOFA และ NEWS2 แล้วอ้างถึงตาราง"));
  out.push(table("ค่า AUROC และ AUPRC ในชุดทดสอบภายในฐานข้อมูล MIMIC-IV", ["โมเดลหรือเกณฑ์", "AUROC", "AUPRC"], [
    ...MODELS.map(([k, l]) => [`XGBoost: ${l}`, f3(m(k).internal?.auroc), f3(m(k).internal?.auprc)]),
    ...BASE.map(([k, l]) => [l, f3(b(k).internal?.auroc), f3(b(k).internal?.auprc)]),
  ], [4306, 2000, 2000], `ค่า AUPRC ของการทำนายแบบสุ่มเท่ากับสัดส่วนจุดทำนายที่เกิดภาวะ คือ ${pct(meta.internal_prevalence, 2) === P ? P : (meta.internal_prevalence).toFixed(3)}`));

  const LT = R && R.lead_time && R.lead_time.models;
  if (LT) {
    const rows = [];
    // models first, then the qSOFA / NEWS2 baselines if lead_time.json has them (keys "qsofa", "news2")
    for (const [k, l] of [...MODELS, ...BASE]) for (const [thr, r] of Object.entries(LT[k] || {}))
      rows.push([l, thr, pct(r.detection_rate), has(r.median_lead_h) ? r.median_lead_h.toFixed(1) : P, pct(r.pct_ge_6h)]);
    const c = LT.combined && Object.values(LT.combined)[0];
    out.push(["p", `เมื่อวัดระยะเวลาการเตือนล่วงหน้าในผู้ป่วยที่เกิดภาวะในชุดทดสอบภายใน ${n0(R.lead_time.n_septic_test)} ครั้ง${c ? ` โมเดลชุดตัวแปรทั้งสองกลุ่มร่วมกันที่เกณฑ์ ${c.threshold} ตรวจพบผู้ป่วยก่อนเริ่มเกิดภาวะร้อยละ ${pct(c.detection_rate)} โดยมีค่ามัธยฐานของเวลาเตือนล่วงหน้า ${c.median_lead_h.toFixed(1)} ชั่วโมง` : ""} ดัง${ref()}`]);
    out.push(table("ระยะเวลาการเตือนล่วงหน้าในชุดทดสอบภายใน", ["โมเดลหรือเกณฑ์", "จุดตัด", "ตรวจพบ (ร้อยละ)", "มัธยฐาน (ชั่วโมง)", "เตือน ≥ 6 ชม. (ร้อยละ)"], rows, [2706, 1300, 1400, 1450, 1450], null));
  } else {
    out.push(["ph", "⟦ระยะเวลาการเตือนล่วงหน้า: ยังไม่มีในไฟล์ผล ต้องรันขั้นวิเคราะห์ระยะเวลาเตือนล่วงหน้าบนข้อมูลจริง และวิเคราะห์ของ qSOFA กับ NEWS2 เพิ่มให้ครบตามวัตถุประสงค์ข้อ 1.2.1⟧"]);
  }

  // ---------------------------------------------------------------- 4.3 reliance
  out.push(["h2", "4.3 การพึ่งพาลักษณะเชิงกระบวนการสังเกตของโมเดล"]);
  out.push(say(() => `เมื่อคำนวณสัดส่วนของผลรวมค่าสัมบูรณ์ SHAP ที่มาจากตัวแปรกลุ่มลักษณะเชิงกระบวนการสังเกต โมเดลชุดตัวแปรทั้งสองกลุ่มร่วมกันมีสัดส่วนดังกล่าวร้อยละ ${pct(m("combined").process_reliance_ratio)} ส่วนอีกร้อยละ ${pct(has(m("combined").process_reliance_ratio) ? 1 - m("combined").process_reliance_ratio : null)} มาจากค่าทางสรีรวิทยา ดัง${ref()}`,
    "บรรยายสัดส่วนค่า SHAP ที่มาจากลักษณะเชิงกระบวนการสังเกตของแต่ละโมเดล แล้วอ้างถึงตาราง"));
  out.push(table("สัดส่วนค่า SHAP ที่มาจากตัวแปรกลุ่มลักษณะเชิงกระบวนการสังเกต", ["ชุดตัวแปร", "สัดส่วน (ร้อยละ)"],
    MODELS.map(([k, l]) => [l, pct(m(k).process_reliance_ratio)]), [5306, 3000],
    "ชุดตัวแปรค่าทางสรีรวิทยาไม่มีตัวแปรกลุ่มลักษณะเชิงกระบวนการสังเกต และชุดตัวแปรลักษณะเชิงกระบวนการสังเกตไม่มีค่าทางสรีรวิทยา สัดส่วนของสองชุดนี้จึงเป็นร้อยละ 0 และ 100 ตามการออกแบบ"));
  const top = m("combined").top_features;
  if (!R || top) {
    const rows = top ? top.slice(0, 10).map((t, i) => [String(i + 1), featureName(t.feature), t.group === "observation" ? "กระบวนการสังเกต" : "สรีรวิทยา", t.mean_abs_shap.toFixed(4)])
      : Array.from({ length: 10 }, (_, i) => [String(i + 1), P, P, P]);
    out.push(say(() => {
      const obs = top.slice(0, 10).filter((t) => t.group === "observation").length;
      return `ตัวแปรที่มีค่าเฉลี่ยสัมบูรณ์ SHAP สูงสุดของโมเดลชุดตัวแปรทั้งสองกลุ่มร่วมกัน คือ ${featureName(top[0].feature)} และใน 10 อันดับแรกเป็นตัวแปรกลุ่มลักษณะเชิงกระบวนการสังเกต ${obs} ตัว ดัง${ref()}`;
    }, "บรรยายตัวแปรที่มีน้ำหนักสูงสุด แล้วอ้างถึงตาราง"));
    out.push(table("ตัวแปร 10 อันดับแรกตามค่าเฉลี่ยสัมบูรณ์ SHAP ของโมเดลชุดตัวแปรทั้งสองกลุ่มร่วมกัน", ["อันดับ", "ตัวแปร", "กลุ่ม", "ค่าเฉลี่ยสัมบูรณ์ SHAP"], rows, [900, 4006, 1700, 1700], null));
  }

  // ---------------------------------------------------------------- 4.4 cross-hospital
  out.push(["h2", "4.4 ประสิทธิภาพและการปรับเทียบความน่าจะเป็นเมื่อทดสอบข้ามโรงพยาบาล"]);
  // a relative change described in words: positive = fell, negative = rose
  const chg = (x) => (!has(x) ? P : x >= 0 ? `ลดลงร้อยละ ${pct(x)}` : `เพิ่มขึ้นร้อยละ ${pct(-x)}`);
  out.push(say(() => {
    const d = MODELS.map(([k, l]) => [l, relDrop(m(k).internal?.auroc, m(k).external?.auroc)]).sort((a, c) => c[1] - a[1]);
    return `เมื่อนำโมเดลไปทดสอบกับฐานข้อมูล eICU ค่า AUROC ของชุดตัวแปร${d[0][0]}${chg(d[0][1])} ชุดตัวแปร${d[1][0]}${chg(d[1][1])} และชุดตัวแปร${d[2][0]}${chg(d[2][1])} เมื่อเทียบกับการทดสอบภายใน ดัง${ref()}`;
  }, "บรรยายร้อยละการลดลงของ AUROC และ AUPRC ของแต่ละชุดตัวแปร แล้วอ้างถึงตาราง"));
  out.push(table("ค่า AUROC และ AUPRC ในการทดสอบภายในเทียบกับการทดสอบข้ามโรงพยาบาล", ["ชุดตัวแปร", "AUROC ภายใน", "AUROC eICU", "ลดลง (ร้อยละ)", "AUPRC ภายใน", "AUPRC eICU", "ลดลง (ร้อยละ)"],
    MODELS.map(([k, l]) => {
      const x = m(k);
      return [l, f3(x.internal?.auroc), f3(x.external?.auroc), pct(relDrop(x.internal?.auroc, x.external?.auroc)), f3(x.internal?.auprc), f3(x.external?.auprc), pct(relDrop(x.internal?.auprc, x.external?.auprc))];
    }), [2106, 1033, 1033, 1033, 1033, 1034, 1034],
    `ค่า AUPRC ขึ้นกับสัดส่วนผู้เกิดภาวะ ซึ่งเท่ากับร้อยละ ${pct(meta.internal_prevalence, 2)} ในชุดทดสอบภายใน และร้อยละ ${pct(meta.external_prevalence, 2)} ในฐานข้อมูล eICU`));
  out.push(say(() => {
    const bits = MODELS.map(([k, l]) => `ชุดตัวแปร${l}มีค่า ECE ${f3(m(k).internal?.ece)} ในการทดสอบภายใน และ ${f3(m(k).external?.ece)} ในฐานข้อมูล eICU`);
    return `ด้านการปรับเทียบความน่าจะเป็น ${bits.join(" ")} ดัง${ref()} และกราฟการปรับเทียบดังภาพที่ 4.1`;
  }, "บรรยายค่า Brier score และ ECE ของแต่ละชุดตัวแปร แล้วอ้างถึงตารางและภาพที่ 4.1"));
  out.push(table("ค่า Brier score และ Expected Calibration Error (ECE) ในการทดสอบภายในและข้ามโรงพยาบาล", ["ชุดตัวแปร", "Brier ภายใน", "Brier eICU", "ECE ภายใน", "ECE eICU"],
    MODELS.map(([k, l]) => [l, f3(m(k).internal?.brier), f3(m(k).external?.brier), f3(m(k).internal?.ece), f3(m(k).external?.ece)]),
    [2706, 1400, 1400, 1400, 1400], "ค่าที่ต่ำกว่าแสดงถึงการปรับเทียบที่ดีกว่า"));
  out.push(["figure", { caption: "ภาพที่ 4.1", title: "กราฟการปรับเทียบความน่าจะเป็นของโมเดลทั้ง 3 ชุดตัวแปร (ก) ชุดทดสอบภายใน MIMIC-IV (ข) ฐานข้อมูล eICU", path: R ? figurePath : null }]);

  // ---------------------------------------------------------------- 4.5 relation
  out.push(["h2", "4.5 ความสัมพันธ์ระหว่างการพึ่งพาลักษณะเชิงกระบวนการสังเกตกับการลดลงของประสิทธิภาพ"]);
  out.push(say(() => {
    const r = MODELS.map(([k, l]) => [l, m(k).process_reliance_ratio, relDrop(m(k).internal?.auroc, m(k).external?.auroc)]).sort((a, c) => a[1] - c[1]);
    const order = r.map((x) => `ชุดตัวแปร${x[0]} (การพึ่งพาร้อยละ ${pct(x[1])} AUROC ${chg(x[2])})`).join(" ");
    return `เมื่อเรียงโมเดลจากการพึ่งพาลักษณะเชิงกระบวนการสังเกตน้อยไปมาก ได้แก่ ${order} ค่าสัมประสิทธิ์สหสัมพันธ์เพียร์สันระหว่างสัดส่วนการพึ่งพากับร้อยละการลดลงของ AUROC ซึ่งคำนวณจากโมเดล 3 ชุด เท่ากับ ${has(R.rq4_correlation) ? R.rq4_correlation.toFixed(2) : P} ดัง${ref()}`;
  }, "บรรยายความสัมพันธ์ระหว่างสัดส่วนการพึ่งพากับร้อยละการลดลงของประสิทธิภาพ แล้วอ้างถึงตาราง"));
  out.push(table("สัดส่วนการพึ่งพาลักษณะเชิงกระบวนการสังเกตเทียบกับร้อยละการลดลงของประสิทธิภาพ", ["ชุดตัวแปร", "การพึ่งพา (ร้อยละ)", "AUROC ลดลง (ร้อยละ)", "AUPRC ลดลง (ร้อยละ)"],
    MODELS.map(([k, l]) => [l, pct(m(k).process_reliance_ratio), pct(relDrop(m(k).internal?.auroc, m(k).external?.auroc)), pct(relDrop(m(k).internal?.auprc, m(k).external?.auprc))]),
    [2706, 1866, 1867, 1867], null));

  return out;
};
