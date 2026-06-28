# PROJECT CONTEXT — Sepsis Early-Warning & Trust Platform

> ไฟล์นี้คือ "สมอง" ของโปรเจค ให้ Claude Code อ่านก่อนเริ่มเขียนโค้ดทุกครั้ง
> เป้าหมาย: ทำความเข้าใจทั้งงานวิจัยและ product ที่จะสร้าง เพื่อให้ช่วยพัฒนาได้ตรงเป้า

---

## 0. TL;DR (อ่านอันนี้ก่อน)

เรากำลังสร้าง **แพลตฟอร์มเตือนภัยล่วงหน้าภาวะ Sepsis ที่อธิบายได้และพิสูจน์ความน่าเชื่อถือข้ามโรงพยาบาลได้**

แกนของงานไม่ใช่แค่ "ทำนาย sepsis" (มีคนทำเยอะ) แต่คือการตอบคำถามเชิงวิพากษ์ว่า:
**"โมเดล ML ที่ทำนาย sepsis แม่น — มันแม่นเพราะเข้าใจอาการคนไข้จริง หรือแค่แอบเรียนรู้ว่าหมอวัดคนไข้ถี่แค่ไหน?"**

ลักษณะที่โมเดล "แอบเรียน" นี้เรียกว่า **Observation-Process Features** (ความถี่/จังหวะการวัด) ซึ่งทำให้โมเดลแม่นในโรงพยาบาลเดียวแต่พังเมื่อย้ายโรงพยาบาล เพราะแต่ละที่มีธรรมเนียมการวัด/บันทึกต่างกัน

Product จะพิสูจน์เรื่องนี้ให้เห็นกับตา + ใช้งานทำนายได้จริง

**เวทีเป้าหมาย:** Thailand ICT Awards (TICTA) 2026 — ต้องผ่าน 10 ทีมแรก
**เกณฑ์ตัดสิน:** Uniqueness, Proof of Concept, Functionalities & Features, Quality, Presentation

---

## 1. งานวิจัยเบื้องหลัง (Research Core)

### 1.1 ชื่องานวิจัย
- **TH:** แพลตฟอร์มเตือนภัยล่วงหน้าภาวะ Sepsis ในผู้ป่วยวิกฤตด้วย Explainable Machine Learning และการวิเคราะห์ผลของ Observation-Process Features ต่อ Cross-Hospital Generalization และ Calibration ระหว่างฐานข้อมูล MIMIC-IV และ eICU
- **EN:** An Explainable Machine Learning Platform for Early Sepsis Prediction: The Impact of Observation-Process Features on Cross-Hospital Generalization and Calibration between MIMIC-IV and eICU

### 1.2 คำถามวิจัย (Research Questions)
1. โมเดล ML ทำนาย sepsis ล่วงหน้า 6 ชม. ได้แม่นกว่าเกณฑ์คลินิก (qSOFA, NEWS2) ไหม (วัดด้วย AUROC, AUPRC)
2. ความแม่นยำพึ่งพา observation-process features มากแค่ไหนเทียบกับค่าทางสรีรวิทยาจริง (วัดด้วย SHAP)
3. เมื่อทดสอบข้ามโรงพยาบาล (MIMIC→eICU) ประสิทธิภาพและ calibration ตกลงแค่ไหนภายใต้ distribution shift
4. การตกของประสิทธิภาพข้ามโรงพยาบาลสัมพันธ์กับการพึ่งพา observation-process features หรือไม่

### 1.3 สมมติฐานหลัก
ยิ่งโมเดลพึ่งพา observation-process features มาก → ประสิทธิภาพและ calibration ยิ่งเสื่อมถอยรุนแรงเมื่อใช้ข้ามโรงพยาบาล เทียบกับโมเดลที่พึ่งค่าทางสรีรวิทยาเป็นหลัก

### 1.4 นิยามสำคัญ (Operational Definitions ที่ commit แล้ว)
- **Sepsis onset:** ตามเกณฑ์ Sepsis-3 = suspected infection (culture + antibiotic ภายใน 24 ชม.ของกัน) + SOFA เพิ่ม ≥2 จาก baseline. เวลาที่เข้าเกณฑ์ครั้งแรก = onset
- **Prediction window:** ทำนายล่วงหน้า **6 ชั่วโมง** ก่อน onset (fix ที่ 6 ไม่ใช่ช่วง)
- **Observation-Process Features:** วัดต่อช่วง 1 ชม. = (1) ความถี่การวัด/ชม. (2) ช่วงเวลาห่างระหว่างการวัด (นาที) (3) missingness (0/1 ต่อชม.)
- **Physiological Features:** vital signs (อุณหภูมิ, HR, RR, BP, SpO2) + labs (WBC, lactate, creatinine, platelet). ต่อ 1 ชม.ใช้ค่า last/mean/max/min
- **Performance:** AUROC, AUPRC (พิสัย 0–1, สูง=ดี)
- **Cross-Hospital Generalization:** % การตกของ AUROC/AUPRC ระหว่าง internal (MIMIC) กับ external (eICU)
- **Calibration:** calibration curve + Brier score + ECE (พิสัย 0–1, ต่ำ=ดี)

---

## 2. DATA — สำคัญมาก อ่านให้ครบก่อนแตะข้อมูล

### 2.1 แหล่งข้อมูล
- **MIMIC-IV** = ฐานข้อมูล ICU จากโรงพยาบาลเดียว (Beth Israel Deaconess, US, ปี 2008–2019) → ใช้ **พัฒนาโมเดล (train + internal test)**
- **eICU** = ฐานข้อมูล ICU หลายโรงพยาบาล (200+ รพ.ทั่ว US, ผ่าน Philips eICU) → ใช้ **ทดสอบข้ามโรงพยาบาล (external validation)**
- ทั้งคู่เข้าถึงผ่าน **PhysioNet** (ต้องผ่าน credentialing + CITI training)

### 2.2 ⚠️ กฎเหล็กเรื่องข้อมูล (ห้ามละเมิด)
- **ห้ามเอาข้อมูลผู้ป่วยจริงจาก MIMIC/eICU วางใน LLM API ใด ๆ** (Claude, ChatGPT, รวมถึง Claude Code ถ้าต่อ cloud) — ผิด Data Use Agreement (zero data retention)
- เขียนโค้ดถาม AI ได้ แต่ **ห้าม paste rows ข้อมูลจริง**
- ตอนพัฒนาให้ใช้ **demo version** ของ MIMIC/eICU (ไม่ต้อง credential) ก่อน แล้วค่อยรันจริงบนเครื่อง local ที่มี credential
- ข้อมูลจริงประมวลผลบนเครื่อง local เท่านั้น

### 2.3 สถานะปัจจุบัน
- กำลังขอ PhysioNet access (ใช้แพทย์ที่ปรึกษาเป็น supervisor reference)
- ระหว่างรอ approve → พัฒนา pipeline บน demo data ได้เลย

---

## 3. PIPELINE งานวิจัย (สิ่งที่ต้องเขียนโค้ด — ฝั่ง ML)

ลำดับการทำงาน (แต่ละ step = module แยก):

```
[1] Data Extraction
    - ดึง MIMIC-IV + eICU จาก PhysioNet (BigQuery หรือ local Postgres)
    - กรอง: ผู้ป่วยผู้ใหญ่ (≥18), อยู่ ICU, มีข้อมูลพอ

[2] Sepsis-3 Labeling
    - คำนวณ SOFA score ตามเวลา
    - หา suspected infection (culture + antibiotic ภายใน 24 ชม.)
    - กำหนด sepsis onset = เวลาที่ SOFA เพิ่ม ≥2 + suspected infection ครั้งแรก

[3] Feature Engineering (หัวใจของงาน)
    - แบ่งเป็น hourly time windows
    - กลุ่ม A: Physiological features (vitals + labs, aggregate last/mean/max/min)
    - กลุ่ม B: Observation-Process features (frequency, interval, missingness)
    - สร้าง 3 feature sets: [A only] / [B only] / [A+B] ← สำหรับ ablation

[4] Model Training
    - XGBoost เป็นหลัก
    - train แต่ละ feature set แยก
    - baseline เปรียบเทียบ: qSOFA, NEWS2 (rule-based)

[5] Internal Validation (บน MIMIC)
    - AUROC, AUPRC, calibration (Brier, ECE)
    - lead-time analysis (เตือนล่วงหน้าได้กี่ชม.จริง)

[6] External Validation (train MIMIC → test eICU)
    - วัด performance drop %
    - วัด calibration drop
    - เทียบระหว่าง feature set A vs B vs A+B

[7] SHAP Analysis
    - คำนวณ SHAP values
    - วัดว่าโมเดลให้น้ำหนัก observation-process มากแค่ไหน
    - เชื่อม: feature set ที่พึ่ง observation-process มาก → drop มากกว่าไหม (ตอบ RQ4)
```

### 3.1 Tech stack ฝั่ง ML
- Python, pandas, numpy
- scikit-learn, XGBoost
- SHAP (TreeExplainer สำหรับ XGBoost)
- matplotlib/seaborn สำหรับกราฟ

---

## 4. PRODUCT — สิ่งที่ทำให้เป็น "ICT product" ไม่ใช่แค่ paper

> นี่คือส่วนที่ทำให้ผ่านเกณฑ์ TICTA (PoC + Functionalities)
> Product ห่อหุ้มงานวิจัย ให้กรรมการจับต้อง/demo ได้

### 4.1 Tech stack ฝั่ง product (ตามที่ทีมถนัด)
- **Backend:** FastAPI (Python) — โหลดโมเดลที่ train แล้ว, serve prediction + SHAP
- **Frontend:** Next.js + React + TypeScript
- **Deploy:** Vercel (frontend) + Railway/Render (backend)
- **DB (ถ้าต้องเก็บ case):** PostgreSQL
- **สำคัญ:** product รันบน demo/synthetic data หรือ aggregated results เท่านั้น — ไม่ฝังข้อมูลผู้ป่วยจริง

### 4.2 หน้าจอของ Product (3 หน้าหลัก + killer feature)

#### หน้า 1 — Prediction (Sepsis Early Warning)
- Input: กรอกสัญญาณชีพ + lab ของผู้ป่วย (หรือเลือก demo case)
- Output:
  - Risk score ความน่าจะเป็นเกิด sepsis ใน 6 ชม.
  - SHAP chart: feature ไหนผลักความเสี่ยงขึ้น/ลง
  - เทียบกับ qSOFA/NEWS2: โชว์ว่าโมเดลเราเตือนเร็วกว่า
- คล้าย DengueRisk แต่สำหรับ sepsis

#### หน้า 2 — Cross-Hospital Trust Dashboard (จุดขายที่งานอื่นไม่มี)
- โชว์ผลโมเดลบน MIMIC vs eICU เคียงข้างกัน
- กราฟ: AUROC/AUPRC ภายใน vs ข้ามโรงพยาบาล (เห็น performance drop)
- กราฟ calibration ก่อน/หลังข้ามโรงพยาบาล
- เล่าเรื่อง: "โมเดลนี้เชื่อถือได้แค่ไหนเมื่อย้ายโรงพยาบาล"

#### หน้า 3 — "The Cheating AI" Demo (KILLER FEATURE — ตัวชนะ Uniqueness)
- Toggle สลับ 2 โหมด:
  - **โหมด "AI ที่ดูพฤติกรรมการวัด" (with observation-process)** → แม่นมากบน MIMIC แต่พังบน eICU
  - **โหมด "AI ที่ดูอาการจริง" (physiological only)** → แม่นน้อยกว่านิดเดียวบน MIMIC แต่เสถียรบน eICU
- กดแล้วเห็นตัวเลข/กราฟเปลี่ยนทันที
- ทำให้กรรมการ "เห็นกับตา" ว่า AI โกงยังไง และทำไมมันอันตราย
- **นี่คือ feature ที่ไม่มีใครเคยทำ → ตอบเกณฑ์ Uniqueness + Presentation พร้อมกัน**

### 4.3 หลักการ UX
- เป็นเครื่องมือ "สนับสนุนการตัดสินใจ" ไม่ใช่ "วินิจฉัย" (positioning แบบรับผิดชอบ เหมือน DengueRisk)
- มี disclaimer ว่าเป็น decision support ไม่แทนแพทย์
- เน้นความ explainable — ทุกการทำนายมีเหตุผล (SHAP) กำกับ

---

## 5. ทำไมงานนี้ผ่าน 10 ทีมแรก (mapping กับเกณฑ์ TICTA)

| เกณฑ์ | จุดที่งานนี้ตอบ |
|---|---|
| **Uniqueness** | observation-process / "cheating AI" demo — มุมที่ไม่มีงานนักเรียนทำ |
| **Proof of Concept** | dashboard รัน + demo ได้จริง บน demo data |
| **Functionalities & Features** | 3 หน้า + toggle + SHAP + cross-hospital comparison |
| **Quality** | external validation (MIMIC→eICU) + calibration — research rigor ระดับสูง |
| **Presentation** | killer demo + analogy "AI แอบดูว่าหมอวัดคนไข้ถี่แค่ไหน" |

**Positioning หลัก:** ไม่ใช่ "อีกหนึ่งโมเดลทำนายโรค" แต่คือ **"เครื่องมือ health AI ที่พิสูจน์ได้ว่าเชื่อถือได้ข้ามโรงพยาบาล"** — แก้ปัญหา trustworthiness ที่เป็นอุปสรรคใหญ่ที่สุดของ medical AI

---

## 6. สิ่งที่ทีมถนัด (ใช้ประกอบการตัดสินใจ technical)
- Stack หลัก: Python, FastAPI, React/Next.js, PostgreSQL, Docker, Vercel/Railway
- เคยทำ: DengueRisk (XGBoost + SHAP + FastAPI + Next.js, deploy บน Vercel) — ใช้ pattern เดียวกันได้
- มี ML background: scikit-learn, XGBoost, SHAP

---

## 7. สิ่งที่ยังไม่ fix / ต้องตัดสินใจระหว่างทาง
- ชื่อ product (ยังไม่เลือก — แนว SepsisGuard / SepsisLens / VeritasSepsis)
- จะ deploy โมเดลจริง หรือใช้ pre-computed results ใน product (ขึ้นกับข้อจำกัด DUA)
- รายละเอียด suspected infection window (อาจปรับตาม implementation มาตรฐาน เช่น PhysioNet Challenge 2019)

---

## 8. กฎการทำงานสำหรับ Claude Code
1. อ่านไฟล์นี้ก่อนเริ่มทุก session
2. ไม่เอาข้อมูลผู้ป่วยจริงเข้า context — ใช้ demo/synthetic เท่านั้น
3. แยก code เป็น module ตาม pipeline (section 3) — data / labeling / features / train / validate / shap
4. ฝั่ง product แยกจากฝั่ง research ชัดเจน (research/ กับ app/)
5. ทุก feature ทำให้ explainable + reproducible (เก็บ seed, log ผล)
6. priority: ให้ killer demo (หน้า 3) ทำงานได้ เพราะเป็นตัวชนะ
