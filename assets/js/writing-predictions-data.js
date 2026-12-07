export const PREDICTION_FORMAT = "baicaoyuan-writing-v8d-prediction-practice";

export const predictionFunctions = {
  A: "邀请", B: "建议", C: "招募", D: "回复", N: "通知", R: "推荐",
  "A+T": "感谢＋邀请", "B+P": "道歉＋补救", "C+S": "申请", M: "会议纪要",
};
export const predictionMaterials = {
  dual: "双图表", trend: "趋势图", static: "静态图表", mixed: "图文混合",
  text: "文字材料", picture: "图画", contrast: "对照漫画",
};
export const predictionModes = { A: "A · 意义与影响", B: "B · 原因与解释" };

const text = (value) => typeof value === "string" && Boolean(value.trim());
const list = (value) => Array.isArray(value) && value.length > 0;
const strings = (value) => list(value) && value.every(text);

function httpsLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

// The delivery's charts and panels are static drawings displayed as image resources.
const drawingStyle = "text{font-family:Noto Sans CJK SC,sans-serif;font-size:13px;fill:#354f45} .object{font-size:13px} .speech{font-size:17px}";
function staticDrawing(markup) {
  if (!text(markup) || !/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"\s/u.test(markup) ||
      !markup.endsWith("</svg>") || /<!|<\?|\bon[a-z]+\s*=|\bhref\s*=|\burl\s*\(|@import/iu.test(markup)) return false;
  const tags = new Set(["svg", "style", "path", "text", "polyline", "circle", "rect"]);
  return [...markup.matchAll(/<\/?([\w:-]+)/gu)].every((match) => tags.has(match[1])) &&
    [...markup.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gu)].every((match) => match[1] === drawingStyle);
}

function validChart(chart) {
  const { labels, values, series } = chart;
  if (!["bar", "line"].includes(chart.kind) || !text(chart.title) || !text(chart.unit) ||
      !list(labels) || !labels.every((label) => text(label) || Number.isFinite(label)) ||
      !Array.isArray(series) || !Array.isArray(values) || !staticDrawing(chart.svgMarkup)) return false;
  const validRow = (row) => Array.isArray(row) && row.length === labels.length && row.every(Number.isFinite);
  return series.length === 0 ? validRow(values) : strings(series) && values.length === series.length && values.every(validRow);
}

function validMaterial(material, form) {
  const { kind, text: passage, panels = [], charts = [] } = material;
  if (!Array.isArray(panels) || !Array.isArray(charts) || !charts.every(validChart) ||
      !panels.every((panel) => [panel.scene, panel.caption, panel.speech].every(text) && staticDrawing(panel.svgMarkup))) return false;
  if (form === "text") return kind === "text" && text(passage) && !panels.length && !charts.length;
  if (form === "mixed") return kind === "mixed" && list(panels) && list(charts);
  if (form === "picture" || form === "contrast") return kind === form && list(panels) && !charts.length;
  return kind === "charts" && !panels.length && charts.length === (form === "dual" ? 2 : 1);
}

function validSegments(line, fill, slotLabels) {
  return list(line) && line.some((part) => text(part.text)) && line.every((part) =>
    typeof part.text === "string" && (part.type === "fixed" ||
      (part.type === fill && text(part.text) && (!slotLabels || Object.hasOwn(slotLabels, part.slot)))));
}

export function getPredictionCourse(overlays) {
  const matching = overlays.filter((overlay) => overlay?.format === PREDICTION_FORMAT);
  if (matching.length !== 1) return null;
  const course = matching[0];
  if (course.schemaVersion !== 1 || course.basedOn !== "V8D" ||
      ![course.title, course.exam, course.sourcePolicy].every(text)) return null;
  try {
    const { sources, supplements, textStance, slotLabels, casesA, casesB } = course;
    if (!list(Object.keys(sources)) || !Object.values(sources).every((source) =>
      [source.name, source.kind, source.verified].every(text) && httpsLink(source.url) &&
      (!source.officialConfirmation || httpsLink(source.officialConfirmation)))) return null;
    if (!["M", "A+T", "B+P", "C+S"].every((key) => {
      const entry = supplements[key];
      return entry && [entry.title, entry.note].every(text) && strings(entry.frames);
    }) || ![textStance.en, textStance.zh, textStance.usage].every(text) ||
        !list(Object.keys(slotLabels)) || !Object.values(slotLabels).every(text)) return null;
    const validCase = (item, part) => item.id?.startsWith(`pred-${part.toLowerCase()}-`) &&
      /^pred-[ab]-[a-z\d-]+$/u.test(item.id) && item.kind === "original-prediction-practice" &&
      [item.title, item.topic, item.prompt, item.riskZh, item.sourceStatus].every(text) &&
      [1, 2].includes(item.priority) && strings(item.sourceRefs) && item.sourceRefs.every((ref) => Object.hasOwn(sources, ref)) &&
      strings(item.routeZh) && item.phrases.length === 4 && item.phrases.every((pair) => [pair.en, pair.zh].every(text)) &&
      [item.wordCount, item.fixedWords, item.fillWords].every(Number.isInteger) &&
      item.wordCount === item.fixedWords + item.fillWords && Array.isArray(item.paragraphs) && item.paragraphs.length === 3 &&
      strings(item.plainParagraphs) && item.plainParagraphs.length === 3;
    if (casesA.length !== 12 || casesB.length !== 12 ||
        new Set([...casesA, ...casesB].map(({ id }) => id)).size !== 24 ||
        !casesA.every((item) => validCase(item, "A") && Object.hasOwn(predictionFunctions, item.module) &&
          [item.directions, item.greeting, item.signoff].every(text) && item.paragraphs.every((line) => validSegments(line, "prepared"))) ||
        !casesB.every((item) => validCase(item, "B") && Object.hasOwn(predictionMaterials, item.materialForm) &&
          Object.hasOwn(predictionModes, item.mode) && validMaterial(item.material, item.materialForm) &&
          item.paragraphs.every((rows) => list(rows) && rows.every((line) => validSegments(line, "fill", slotLabels))) &&
          item.readyPoints.length === 2 && item.readyPoints.every((point) => [point.zh, point.en].every(text)) &&
          [item.transfer.title, item.transfer.sameFrame, item.transfer.zh, item.transfer.en].every(text) &&
          casesB.some((target) => target.id === item.transfer.caseId && target.id !== item.id && target.mode === item.mode))) return null;
  } catch {
    return null;
  }
  return course;
}
