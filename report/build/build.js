// Builds the 5-chapter report .docx (layout per the IPST/SSWT report-writing guide, April 2554):
// A4, TH Sarabun New, chapter title 22pt bold, main heading 18pt bold, sub heading 16pt bold,
// body 16pt, margins left/top 1.5", right/bottom 1", page number centred at the bottom,
// front matter numbered ก ข ค, body numbered 1.. with no number on the first page of a chapter.
//
//   cd report/build && npm install && node build.js [text-dump-path]
//   (or NODE_PATH=<dir with docx>/node_modules node report/build/build.js)
const fs = require("fs");
const path = require("path");
const D = require("docx");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, Footer, PageNumber, NumberFormat,
  AlignmentType, HeadingLevel, SectionType, WidthType, BorderStyle, HeightRule, VerticalAlign,
  TableOfContents, StyleLevel, TabStopType, ImageRun,
} = D;

const HERE = __dirname;
// REPORT_FULL=1 builds the long edition (…_full.docx); the default is the short edition the teacher asked for.
const FULL = !!process.env.REPORT_FULL;
const OUT = process.env.REPORT_OUT || path.join(HERE, "..", FULL ? "VeritasSepsis_Report_5Chapters_full.docx" : "VeritasSepsis_Report_5Chapters.docx");
// Word fills the two tables of contents when it opens the file (it asks first). REPORT_NO_FIELD_PROMPT=1
// turns that off, for a copy whose fields are updated by script instead.
const UPDATE_FIELDS_ON_OPEN = !process.env.REPORT_NO_FIELD_PROMPT;
const P = JSON.parse(fs.readFileSync(path.join(HERE, "proposal_paragraphs.json"), "utf8"));

// ---------------------------------------------------------------- source paragraphs + edits
const esc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const loose = (s) => s.replace(/\s+/g, "").split("").map(esc).join("\\s*");
function S(n, edits = []) {
  let t = P[String(n)];
  if (t === undefined) throw new Error(`no source paragraph ${n}`);
  t = t.replace(/\s+/g, " ").trim();
  for (const e of edits) {
    const span = e.length === 3;
    const re = span ? new RegExp(loose(e[0]) + "[\\s\\S]*?" + loose(e[1])) : new RegExp(loose(e[0]));
    if (!re.test(t)) throw new Error(`P${n}: anchor not found: "${e[0].slice(0, 50)}"${span ? ` … "${e[1].slice(0, 40)}"` : ""}`);
    t = t.replace(re, () => (span ? e[2] : e[1]));
  }
  return t.replace(/\s+/g, " ").trim();
}
// Chapter 4 numbers come from the aggregate results file research/export_real_results.py writes.
//   REPORT_RESULTS=<real_validation.json>  fill chapter 4 from that file (and draw its figure)
//   REPORT_BANNER="..."                     a highlighted line at the top of chapter 4 (e.g. a draft warning)
// Without REPORT_RESULTS chapter 4 keeps its layout with highlighted placeholders.
// Defaults come from report.config.json (paths relative to the repo root); REPORT_RESULTS=none
// builds chapter 4 with placeholders only.
const ROOT = path.join(HERE, "..", "..");
const CFG_PATH = path.join(HERE, "report.config.json");
const CFG = fs.existsSync(CFG_PATH) ? JSON.parse(fs.readFileSync(CFG_PATH, "utf8")) : {};
const fromRoot = (p) => (p ? path.resolve(ROOT, p) : null);
const RESULTS_PATH = process.env.REPORT_RESULTS === "none" ? null : (process.env.REPORT_RESULTS ? path.resolve(process.env.REPORT_RESULTS) : fromRoot(CFG.results));
const results = RESULTS_PATH ? JSON.parse(fs.readFileSync(RESULTS_PATH, "utf8")) : null;
const NOTE_PATH = RESULTS_PATH ? (process.env.REPORT_NOTE ? path.resolve(process.env.REPORT_NOTE) : (process.env.REPORT_RESULTS ? null : fromRoot(CFG.resultsNote))) : null;
const resultsNote = NOTE_PATH ? fs.readFileSync(NOTE_PATH, "utf8").trim() : null;
let figurePath = null;
if (results) {
  const { execFileSync } = require("child_process");
  // the repo's virtualenv python (bin/ on macOS/Linux, Scripts\ on Windows), else python on PATH
  const venvPy = process.platform === "win32" ? path.join(ROOT, ".venv", "Scripts", "python.exe") : path.join(ROOT, ".venv", "bin", "python");
  const py = process.env.REPORT_PYTHON || (fs.existsSync(venvPy) ? venvPy : "python");
  figurePath = path.join(process.env.REPORT_FIG_DIR || path.join(HERE, "fig"), "calibration.png");
  fs.mkdirSync(path.dirname(figurePath), { recursive: true });
  execFileSync(py, [path.join(HERE, "figures.py"), RESULTS_PATH, figurePath], { stdio: "inherit" });
}
const C = require("./content.js")({ S, full: FULL, results, figurePath, resultsNote });
if (process.env.REPORT_BANNER) C.chapters[3].blocks.unshift(["ph", `⟦${process.env.REPORT_BANNER}⟧`]);

// ---------------------------------------------------------------- layout constants
const FONT = "TH Sarabun New";
const SZ = { body: 32, sub: 32, main: 36, chapter: 44, cover: 36, table: 28 };
const PAGE = { size: { width: 11906, height: 16838 }, margin: { top: 2160, left: 2160, right: 1440, bottom: 1440, header: 720, footer: 1440 } };
const TEXT_W = PAGE.size.width - PAGE.margin.left - PAGE.margin.right; // 8306
const SINGLE = { line: 240, before: 0, after: 0 };

function runs(text, base = {}) {
  const out = [];
  const re = /⟦([^⟧]*)⟧|«([^»]*)»/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    if (m[1] !== undefined) out.push(new TextRun({ text: `[${m[1]}]`, highlight: "yellow", ...base }));
    else out.push(new TextRun({ text: m[2], ...base, bold: true }));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}
const blank = (size = SZ.body) => new Paragraph({ spacing: SINGLE, children: [new TextRun({ text: "", size })] });
const body = (text) => new Paragraph({ alignment: AlignmentType.THAI_DISTRIBUTE, indent: { firstLine: 720 }, spacing: SINGLE, children: runs(text) });
const centred = (text, size, bold = false, before = 0, extra = {}) =>
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { ...SINGLE, before }, ...extra, children: runs(text, { size, bold }) });
const h1 = (lines, extra = {}) =>
  new Paragraph({ heading: HeadingLevel.HEADING_1, ...extra, children: lines.map((t, i) => new TextRun(i ? { text: t, break: 1 } : { text: t })) });
const h2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text })] });
const h3 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text })] });

// Results tables (guide: caption above, "ตารางที่ x" bold then two spaces then the title) and
// figures (caption below, centred). Both captions carry their own style so the front matter's
// สารบัญตาราง / สารบัญภาพ can list them.
function resultTable(t) {
  const line = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const borders = { top: line, bottom: line, left: line, right: line };
  const total = t.widths.reduce((a, c) => a + c, 0);
  const cell = (text, w, bold, align) => new TableCell({
    width: { size: w, type: WidthType.DXA }, borders, verticalAlign: VerticalAlign.CENTER,
    margins: { top: 20, bottom: 20, left: 80, right: 80 },
    children: [new Paragraph({ alignment: align, spacing: SINGLE, children: runs(text, { size: SZ.table, bold }) })],
  });
  const row = (cells, bold, header = false) => new TableRow({
    tableHeader: header, cantSplit: true,
    children: cells.map((c, i) => cell(String(c), t.widths[i], bold, i === 0 && !header ? AlignmentType.LEFT : AlignmentType.CENTER)),
  });
  const out = [
    new Paragraph({ style: "TableCaption", spacing: { line: 240, before: 120, after: 0 }, children: [new TextRun({ text: t.caption, bold: true }), new TextRun({ text: `  ${t.title}` })] }),
    new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: t.widths, rows: [row(t.head, true, true), ...t.rows.map((r) => row(r, false))] }),
  ];
  if (t.note) out.push(new Paragraph({ spacing: SINGLE, children: runs(`หมายเหตุ  ${t.note}`, { size: SZ.table }) }));
  out.push(blank());
  return out;
}
function resultFigure(f) {
  const out = [];
  if (f.path && fs.existsSync(f.path)) {
    const px = Math.round((14.5 / 2.54) * 96); // 14.5 cm wide; docx-js sizes images in 96-dpi pixels
    out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 240, before: 120, after: 0 }, keepNext: true,
      children: [new ImageRun({ type: "png", data: fs.readFileSync(f.path), transformation: { width: px, height: Math.round(px * 0.48) } })] }));
  } else {
    out.push(body("⟦ภาพนี้สร้างอัตโนมัติจากไฟล์ผลเมื่อรันกับข้อมูลจริง⟧"));
  }
  out.push(new Paragraph({ style: "FigureCaption", alignment: AlignmentType.CENTER, spacing: SINGLE, children: [new TextRun({ text: f.caption, bold: true }), new TextRun({ text: `  ${f.title}` })] }));
  out.push(blank());
  return out;
}
function blocks(list) {
  return list.flatMap(([kind, x]) => {
    if (kind === "h2") return [h2(x)];
    if (kind === "h3") return [h3(x)];
    if (kind === "p" || kind === "i" || kind === "ph") return [body(x)];
    if (kind === "table") return resultTable(x);
    if (kind === "figure") return resultFigure(x);
    throw new Error(`unknown block kind ${kind}`);
  });
}

// ---------------------------------------------------------------- covers
const BOX = { style: BorderStyle.SINGLE, size: 6, color: "000000" };
function logoBox() {
  return new Table({
    alignment: AlignmentType.CENTER,
    width: { size: 2160, type: WidthType.DXA },
    columnWidths: [2160],
    rows: [new TableRow({
      height: { value: 2160, rule: HeightRule.EXACT },
      children: [new TableCell({
        width: { size: 2160, type: WidthType.DXA },
        verticalAlign: VerticalAlign.CENTER,
        borders: { top: BOX, bottom: BOX, left: BOX, right: BOX },
        children: [centred("⟦ตราโรงเรียน 1.5 x 1.5 นิ้ว⟧", 28)],
      })],
    })],
  });
}
function cover(inner) {
  const out = [logoBox(), blank(), centred("โครงงานคอมพิวเตอร์", SZ.chapter, true), centred(`เรื่อง ${C.titleTh}`, SZ.chapter, true)];
  out.push(centred("โดย", SZ.cover, false, inner ? 900 : 1500));
  for (const a of C.authors) out.push(centred(a, SZ.cover));
  if (inner) {
    out.push(centred("ครูที่ปรึกษา", SZ.cover, false, 600));
    out.push(centred("⟦คำนำหน้า ชื่อ นามสกุล ของครูที่ปรึกษา⟧", SZ.cover));
  }
  C.course.forEach((line, i) => out.push(centred(line, SZ.cover, false, i === 0 ? (inner ? 900 : 1900) : 0)));
  return out;
}

// ---------------------------------------------------------------- footers
const numberFooter = () => new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: SINGLE, children: [new TextRun({ children: [PageNumber.CURRENT], size: SZ.body })] })] });
const emptyFooter = () => new Footer({ children: [new Paragraph({ spacing: SINGLE, children: [] })] });

// ---------------------------------------------------------------- appendix table
function planTable() {
  const first = 2906, col = 540;
  const line = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const borders = { top: line, bottom: line, left: line, right: line };
  const cell = (children, width, opts = {}) => new TableCell({ width: { size: width, type: WidthType.DXA }, borders, verticalAlign: VerticalAlign.CENTER, margins: { top: 20, bottom: 20, left: 50, right: 50 }, children, ...opts });
  const txt = (t, align, bold = false) => new Paragraph({ alignment: align, spacing: SINGLE, children: [new TextRun({ text: t, size: SZ.table, bold })] });
  const header = new TableRow({
    tableHeader: true,
    children: [cell([txt("กิจกรรม", AlignmentType.CENTER, true)], first),
      ...C.appendix.months.map((m) => { const [a, b] = m.split(" "); return cell([txt(a, AlignmentType.CENTER, true), txt(b, AlignmentType.CENTER, true)], col); })],
  });
  const rows = C.appendix.plan.map(([name, on]) => new TableRow({
    cantSplit: true,
    children: [cell([txt(name, AlignmentType.LEFT)], first), ...C.appendix.months.map((_, i) => cell([txt(on.includes(i) ? "✓" : "", AlignmentType.CENTER)], col))],
  }));
  return new Table({ width: { size: TEXT_W, type: WidthType.DXA }, columnWidths: [first, ...C.appendix.months.map(() => col)], rows: [header, ...rows] });
}

// ---------------------------------------------------------------- sections
const base = (extra = {}) => ({ page: { ...PAGE, ...extra } });
const sections = [];

// outer cover, then the inner cover on a new page (a 1pt-high break paragraph, so the inner logo stays at the top margin)
const coverBreak = new Paragraph({ pageBreakBefore: true, spacing: { line: 20, lineRule: "exact", before: 0, after: 0 }, children: [new TextRun({ text: "", size: 2 })] });
sections.push({ properties: base(), children: [...cover(false), coverBreak, ...cover(true)] });

sections.push({
  properties: { ...base({ pageNumbers: { start: 1, formatType: NumberFormat.THAI_LETTERS } }), type: SectionType.NEXT_PAGE },
  footers: { default: numberFooter() },
  children: [
    h1(["บทคัดย่อ"]), blank(), ...blocks(C.abstract),
    h1(["กิตติกรรมประกาศ"], { pageBreakBefore: true }), blank(), ...blocks(C.acknowledgement),
    centred("สารบัญ", SZ.chapter, true, 0, { pageBreakBefore: true }), blank(),
    new Paragraph({ alignment: AlignmentType.RIGHT, spacing: SINGLE, children: [new TextRun({ text: "หน้า" })] }),
    new TableOfContents("สารบัญ", { hyperlink: true, headingStyleRange: "1-2" }),
    h1(["สารบัญตาราง"], { pageBreakBefore: true }), blank(),
    new Paragraph({ spacing: SINGLE, tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }], children: [new TextRun({ text: "ตารางที่\tหน้า" })] }),
    new TableOfContents("สารบัญตาราง", { hyperlink: true, stylesWithLevels: [new StyleLevel("TableCaption", 1)] }),
    h1(["สารบัญภาพ"], { pageBreakBefore: true }), blank(),
    new Paragraph({ spacing: SINGLE, tabStops: [{ type: TabStopType.RIGHT, position: TEXT_W }], children: [new TextRun({ text: "ภาพที่\tหน้า" })] }),
    new TableOfContents("สารบัญภาพ", { hyperlink: true, stylesWithLevels: [new StyleLevel("FigureCaption", 1)] }),
  ],
});

const chapterProps = (first) => ({ ...base(first ? { pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } : {}), type: SectionType.NEXT_PAGE, titlePage: true });
const chapterFooters = () => ({ default: numberFooter(), first: emptyFooter() });

C.chapters.forEach((ch, i) => {
  sections.push({ properties: chapterProps(i === 0), footers: chapterFooters(), children: [h1([`บทที่ ${ch.num}`, ch.title]), blank(), ...blocks(ch.blocks)] });
});

const ref = (text) => new Paragraph({ alignment: AlignmentType.LEFT, indent: { left: 850, hanging: 850 }, spacing: SINGLE, children: [new TextRun({ text })] });
sections.push({ properties: chapterProps(false), footers: chapterFooters(), children: [h1(["เอกสารอ้างอิง"]), blank(), ...C.refsThai.map(ref), ...C.refsEng.map(ref)] });

sections.push({
  properties: chapterProps(false), footers: chapterFooters(),
  children: [
    h1(["ภาคผนวก"]), blank(),
    h2("ภาคผนวก ก แผนการดำเนินงานวิจัย"), blank(),
    new Paragraph({ style: "TableCaption", children: [new TextRun({ text: "ตารางที่ ก.1", bold: true }), new TextRun({ text: `  ${C.appendix.caption}` })] }),
    planTable(),
  ],
});

// ---------------------------------------------------------------- checks before writing
// compare citations without spaces, brackets or commas, so "Name (2020)" and "(Name, 2020)" both count
const flat = (s) => s.replace(/[\s(),]+/g, "");
const corpus = flat([...C.abstract, ...C.acknowledgement, ...C.chapters.flatMap((c) => c.blocks)].map((b) => (typeof b[1] === "string" ? b[1] : "")).join("\n"));
const problems = [];
for (const k of C.citeKeys) if (!corpus.includes(flat(k))) problems.push(`citation never appears in the text: ${k}`);
if (C.citeKeys.length !== C.refsThai.length + C.refsEng.length) problems.push(`citation keys (${C.citeKeys.length}) != reference entries (${C.refsThai.length + C.refsEng.length})`);
const firstWord = (r) => r.split(/[,.(]/)[0].trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
for (let i = 1; i < C.refsEng.length; i++) if (firstWord(C.refsEng[i - 1]) > firstWord(C.refsEng[i])) problems.push(`English references out of order near: ${C.refsEng[i].slice(0, 40)}`);
for (const banned of ["Wang และคณะ (2025)", "กระทรวงสาธารณสุข (2565)"]) if (corpus.includes(flat(banned))) problems.push(`banned source present: ${banned}`);
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

// ---------------------------------------------------------------- document
const heading = (size, paragraph) => ({ run: { font: FONT, size, bold: true, color: "000000" }, paragraph: { keepNext: true, ...paragraph } });
const doc = new Document({
  creator: "VeritasSepsis",
  title: C.titleTh,
  features: { updateFields: UPDATE_FIELDS_ON_OPEN },
  styles: {
    default: {
      document: { run: { font: FONT, size: SZ.body }, paragraph: { spacing: SINGLE } },
      heading1: heading(SZ.chapter, { alignment: AlignmentType.CENTER, spacing: SINGLE }),
      heading2: heading(SZ.main, { alignment: AlignmentType.LEFT, spacing: { line: 240, before: 360, after: 0 } }),
      heading3: heading(SZ.sub, { alignment: AlignmentType.LEFT, indent: { firstLine: 720 }, spacing: SINGLE }),
    },
    paragraphStyles: [
      { id: "TableCaption", name: "TableCaption", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: SZ.body }, paragraph: { keepNext: true, spacing: SINGLE } },
      { id: "FigureCaption", name: "FigureCaption", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: SZ.body }, paragraph: { alignment: AlignmentType.CENTER, spacing: SINGLE } },
    ],
  },
  sections,
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  const words = (list) => list.map((b) => b[1]).join(" ").length;
  console.log(`wrote ${path.relative(process.cwd(), OUT)} (${buf.length} bytes)`);
  console.log(`chapters: ${C.chapters.map((c) => `${c.num}:${c.blocks.length} blocks/${words(c.blocks)} chars`).join("  ")}`);
  console.log(`references: ${C.refsThai.length} Thai + ${C.refsEng.length} English, all ${C.citeKeys.length} cited in the text`);
  if (process.argv[2]) {
    const dump = [];
    for (const ch of C.chapters) { dump.push(`\n===== บทที่ ${ch.num} ${ch.title} =====`); for (const [k, t] of ch.blocks) dump.push(`[${k}] ${t}`); }
    fs.writeFileSync(process.argv[2], dump.join("\n"));
  }
});
