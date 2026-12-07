import { createEssayPicker } from "./writing-essay-picker.js";

export const V8_FORMAT = "baicaoyuan-writing-v8-unified-essay-course";

const existingPromptIds = {
  2010: "wp-2010-cultural-hotpot",
  2012: "wp-2012-water-and-attitude",
  2014: "wp-2014-intergenerational-care",
  2015: "wp-2015-dinner-phones",
  2016: "wp-2016-parental-example",
  2018: "wp-2018-course-choice",
  2019: "wp-2019-climbing-support",
  2020: "wp-2020-procrastination-contrast",
  2021: "wp-2021-support-ones-interests",
  2022: "wp-2022-cross-disciplinary-learning",
  2023: "wp-2023-dragon-boat-culture",
  2024: "wp-2024-parks-mixed",
  2025: "wp-2025-household-appliances",
  2026: "wp-2026-eldercare-robots",
};
const materialNames = { picture: "图画", contrast: "对比图", static: "静态图表", trend: "趋势图表", dual: "双图表", mixed: "图文混合", text: "文字材料" };
const modeNames = { A: "A · 意义与影响", B: "B · 原因与解释" };
const openerFamilies = [
  ["图画与对比", ["picture", "contrast"]],
  ["图表", ["static", "trend", "dual"]],
  ["图文混合与文字", ["mixed", "text"]],
];
const paragraphLabels = ["第一段 · 描述材料", "第二段 · 展开论证", "第三段 · 回应与建议"];
const bodyLabels = {
  A: ["中心判断", "论点一 · 直接作用与例证", "论点二 · 第二层影响", "收束判断"],
  B: ["引出待解释的现象", "原因一 · 机制与情境", "原因二 · 影响实际选择", "收束判断"],
};
const bodyStepLabels = {
  A: ["中心判断", "论点一 · 直接作用", "具体例证", "论点二 · 第二层影响", "收束判断"],
  B: ["引出两点", "原因一 · 机制", "具体情景", "原因二 · 实际选择", "两点综合与解释边界"],
};

export function v8PromptId(item) {
  return existingPromptIds[item.year];
}

const hasItems = (items, size) => Array.isArray(items) && items.length === size;
const isText = (value) => typeof value === "string" && value.trim().length > 0;
const hasContent = (items) => Array.isArray(items) && items.length > 0;
const validFrame = (frame, labels) => Array.isArray(frame) && frame.length > 0 && frame.every((line) =>
  Array.isArray(line) && line.length > 0 && line.every(([kind, value]) => (kind === "F" && isText(value)) || (kind === "S" && isText(labels[value]))));

export function getV8Course(overlays) {
  const course = overlays.find((overlay) => overlay?.format === V8_FORMAT);
  if (course?.schemaVersion !== 1 || !course.templates?.openers || !course.slotLabels ||
      !hasContent(course.cases) || !hasContent(course.topicPacks) || !hasContent(course.quotes) ||
      !hasItems(course.anchorIds, 4)) return null;
  const { templates, slotLabels, cases, topicPacks } = course;
  try {
    const frames = [...Object.keys(materialNames).map((form) => templates.openers[form]), templates.bodyA, templates.bodyB, templates.endingA, templates.endingB];
    if (!frames.every((frame) => validFrame(frame, slotLabels)) || !hasItems(templates.bodyA, 5) ||
        !hasItems(templates.bodyB, 5) || new Set(cases.map((item) => item.id)).size !== cases.length ||
        !["2023", "2015", "2025", "2026"].every((id) => course.anchorIds.includes(id) && cases.some((item) => item.id === id))) return null;
    if (new Set(topicPacks.map((pack) => pack.id)).size !== topicPacks.length ||
        !topicPacks.every((pack) => isText(pack.id) && isText(pack.title) && hasItems(pack.packs, 2) &&
        pack.packs.every((point) => [point.label, point.claim, point.mechanism, point.example, point.result].every(isText)) &&
        [pack.thesis, pack.owner, pack.measures].every((list) => Array.isArray(list) && list.every(isText)) &&
        Array.isArray(pack.subtypes) && pack.subtypes.every((pair) => hasItems(pair, 2) && pair.every(isText)))) return null;
    if (!course.quotes.every((quote) => [quote.en, quote.zh, quote.use, quote.risk].every(isText))) return null;
    if (!cases.every((item) => isText(item.id) && isText(item.title) && materialNames[item.materialForm] && modeNames[item.mode] &&
      topicPacks.some((pack) => pack.id === item.category) && item.source && item.bodySlots &&
      hasItems(item.plainParagraphs, 3) && item.plainParagraphs.every(isText) &&
      hasItems(item.paragraphs, 3) && hasItems(item.paragraphs[1], 5) &&
      item.paragraphs.every((paragraph) => Array.isArray(paragraph) && paragraph.length &&
        paragraph.every((line) => Array.isArray(line) && line.length && line.every((segment) => isText(segment.text) &&
          (segment.type === "fixed" || (segment.type === "fill" && isText(slotLabels[segment.slot])))))))) return null;
    if (!Array.isArray(course.references) || (course.status === "V8D review" && !validateV8DContent(course))) return null;
  } catch {
    return null;
  }
  return course;
}

function validateV8DContent(course) {
  const { openingStudy, endingStudy, bodyStudy, wordBudget, topicPacks, templates, slotLabels } = course;
  const caseIds = new Set(course.cases.map(({ id }) => id));
  const validOpener = ({ form, title, rule }) => Object.hasOwn(templates.openers, form) && [title, rule].every(isText);
  if (openingStudy?.primary?.map(({ form }) => form).join() !== "picture,static" ||
      openingStudy?.variants?.map(({ form }) => form).join() !== "mixed,text" ||
      ![...openingStudy.primary, ...openingStudy.variants].every(validOpener) || !isText(openingStudy.grammar) ||
      !hasItems(templates.endingA, 4) || JSON.stringify(templates.endingA) !== JSON.stringify(templates.endingB) ||
      ![endingStudy?.title, endingStudy?.purposeZh, endingStudy?.usageZh, bodyStudy?.A, bodyStudy?.B].every(isText) ||
      !hasItems(endingStudy.sentenceRoles, 4) || !endingStudy.sentenceRoles.every(isText) ||
      !hasItems(endingStudy.sentenceZh, 4) || !endingStudy.sentenceZh.every(isText) ||
      ![wordBudget?.bodyA, wordBudget?.bodyB, wordBudget?.ending].every(Number.isInteger) ||
      !hasItems(wordBudget.range, 2) || !wordBudget.range.every(Number.isInteger) ||
      wordBudget.ending !== endingStudy.fixedWords) return false;
  if (!course.cases.every((item) => [item.materialSummary, item.usage?.decisionZh, item.routeZh].every(isText) &&
      hasItems(item.paragraphs[2], 4) && hasItems(item.paragraphWordCounts, 3) && item.paragraphWordCounts.every(Number.isInteger) &&
      hasItems(item.paragraphFixedWords, 3) && item.paragraphFixedWords.every(Number.isInteger) &&
      Array.isArray(item.translations))) return false;
  return topicPacks.every((pack) => {
    if (![pack.scopeZh, pack.why].every(isText) || !hasContent(pack.slotBank) ||
        !pack.slotBank.every(({ slot, zh, en }) => Object.hasOwn(slotLabels, slot) && [zh, en].every(isText)) ||
        !hasContent(pack.caseIds) || new Set(pack.caseIds).size !== pack.caseIds.length ||
        !pack.caseIds.every((id) => caseIds.has(id))) return false;
    return [pack.readySentences, pack.slotExamples].every((items) => hasItems(items, pack.caseIds.length) &&
      new Set(items.map(({ caseId }) => caseId)).size === pack.caseIds.length &&
      items.every((item) => pack.caseIds.includes(item.caseId) && Object.hasOwn(modeNames, item.mode) && isText(item.routeZh))) &&
      pack.readySentences.every((item) => [item.topic, item.point1, item.point2, item.measure].every(isText)) &&
      pack.slotExamples.every((item) => [item.openingSlots, item.bodySlots, item.endingSlots].every((slots) =>
        slots && Object.entries(slots).every(([key, value]) => Object.hasOwn(slotLabels, key) && isText(value))));
  });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function disclosure(title, extraClass = "") {
  const details = element("details", `study-details v8-details ${extraClass}`);
  details.append(element("summary", "", title));
  return details;
}

function section(title, className = "v8-panel") {
  const node = element("section", className);
  node.append(element("h3", "", title));
  return node;
}

function en(text) {
  const p = element("p", "v8-en", text);
  p.lang = "en";
  return p;
}

export function segmentParagraph(lines) {
  const p = en();
  for (const [index, line] of lines.entries()) {
    if (index) p.append(" ");
    for (const segment of line) p.append(element("span", `v8-${segment.type}`, segment.text));
  }
  return p;
}

export function segmentLegend() {
  const legend = element("p", "v8-legend");
  legend.append(element("b", "v8-fixed", "绿色固定句架"), " · ", element("b", "v8-fill", "蓝色英文填充"));
  return legend;
}

function frameSegments(lines, labels) {
  return lines.map((line) => line.map(([kind, value]) =>
    kind === "F" ? { type: "fixed", text: value } : { type: "fill", text: `[${labels[value]}]` }));
}

function frameParagraph(lines, labels) {
  return segmentParagraph(frameSegments(lines, labels));
}

function openingSlotLabels(labels, form) {
  if (form === "text") return { ...labels, scene: "材料议题（名词短语）", detail: "材料观点（完整小句）" };
  if (form === "mixed") return { ...labels, scene: "图中场景（完整小句）", detail: "图表数据（完整小句）" };
  if (form === "picture" || form === "contrast") {
    return { ...labels, scene: "图中场景（完整小句）", detail: "画面特征（名词短语）" };
  }
  return { ...labels, scene: "统计主题（名词短语）", detail: "关键发现（含数据的小句）" };
}

function slotList(rows) {
  const list = element("dl", "v8-slot-list");
  for (const [name, text, meaning] of rows) {
    const value = element("dd");
    const phrase = element("span", "v8-fill", text);
    phrase.lang = "en";
    value.append(phrase);
    if (meaning) value.append(element("small", "v8-slot-meaning", meaning));
    list.append(element("dt", "", name), value);
  }
  return list;
}

const caseKey = (item) => `v8-b-${item.year ? "paper" : "original"}-${item.id}`;
const topicKey = (topic) => `v8-b-topic-${topic.id}`;
const topicExampleKey = (topic, caseId) => `v8-b-apply-${topic.id}-${caseId}`;
const caseTitle = (item) => item.year ? `${item.year} · ${item.title}` : item.title;

function lessonLink(title, chapter, id) {
  const link = element("a", "v8-lesson-link", title);
  link.href = `?lesson=${encodeURIComponent(id)}#${chapter}`;
  link.dataset.v8Lesson = id;
  return link;
}

function materialFacts(facts) {
  const numbers = facts.filter((fact) => typeof fact.value === "number");
  if (!numbers.length) return null;
  const region = element("div", "matrix-wrap v8-data-table");
  region.tabIndex = 0;
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", "题卡已有的材料数值");
  const table = element("table");
  table.append(element("caption", "", "题卡已有的材料数值"));
  for (const fact of numbers) {
    const row = table.insertRow();
    const label = element("th", "", fact.statementZh);
    label.scope = "row";
    row.append(label, element("td", "", `${fact.value}${fact.unit === "%" ? "%" : ` ${fact.unit ?? ""}`}`));
  }
  region.append(table);
  return region;
}

function appendBodySteps(container, lines, mode, separateExamples = false) {
  const chunks = separateExamples ? lines.map((line) => [line])
    : [lines.slice(0, 1), lines.slice(1, 3), lines.slice(3, 4), lines.slice(4)];
  const labels = (separateExamples ? bodyStepLabels : bodyLabels)[mode];
  for (const [step, chunk] of chunks.entries()) {
    const block = element("div", "v8-argument-line");
    block.append(element("span", "v8-argument-label", labels[step]), segmentParagraph(chunk));
    container.append(block);
  }
}

function essayParagraph(lines, index, mode, separateExamples) {
  const paragraph = element("section", "v8-essay-paragraph");
  paragraph.append(element("h5", "", paragraphLabels[index]));
  if (index === 1) appendBodySteps(paragraph, lines, mode, separateExamples);
  else paragraph.append(segmentParagraph(lines));
  return paragraph;
}

function essayView(course, item, { facts = [], showTitle = true } = {}) {
  const article = element("article", "v8-essay");
  article.dataset.v8Case = item.id;
  if (showTitle) article.append(element("h4", "", caseTitle(item)));
  article.append(element("p", "v8-caption",
    `${item.year ? "真题题材 · 原创英文示范" : "原创模拟"} · ${materialNames[item.materialForm]} · ${modeNames[item.mode]} · ${item.wordCount} 词`));
  if (item.paragraphWordCounts) {
    article.append(element("p", "v8-caption", `三段词数 ${item.paragraphWordCounts.join(" / ")} · 固定词 ${item.paragraphFixedWords.join(" / ")}`));
  }
  if (!item.year) article.append(element("p", "v8-caption", item.materialForm === "static" ? "图表比例为模拟题设。" : "场景与观点为模拟题设。"));
  if (showTitle && item.materialSummary) article.append(element("p", "", item.materialSummary));
  if (item.usage?.decisionZh) article.append(element("p", "", item.usage.decisionZh));
  article.append(element("p", "v8-route", item.routeZh));
  article.append(segmentLegend());
  const text = element("div", "v8-essay-text");
  text.append(...item.paragraphs.map((paragraph, index) => essayParagraph(paragraph, index, item.mode, Boolean(course.openingStudy))));
  article.append(text);
  const slots = disclosure("看三段填槽对照", "v8-slot-guide");
  item.paragraphs.forEach((paragraph, index) => {
    const labels = index === 0 && course.openingStudy ? openingSlotLabels(course.slotLabels, item.materialForm) : course.slotLabels;
    const unique = new Map(paragraph.flat().filter((part) => part.type === "fill").map((part) => [part.slot, part.text]));
    slots.append(element("h5", "", paragraphLabels[index]), slotList([...unique].map(([key, value]) => [labels[key], value])));
  });
  article.append(slots);
  const bounds = disclosure("审题边界与材料来源", "v8-source-note");
  bounds.append(element("p", "", item.riskZh));
  const table = materialFacts(facts);
  if (table) bounds.append(table);
  if (item.year) bounds.append(element("p", "v8-caption", `交付包标注：${item.source.pdf}，扫描册物理第 ${item.source.page} 页。`));
  article.append(bounds);
  return article;
}

export function createV8PromptExample(course, entry) {
  const item = course?.cases.find((candidate) => v8PromptId(candidate) === entry.id);
  return item ? essayView(course, item, { facts: entry.verifiedFacts, showTitle: false }) : null;
}

function renderCore(course, host, register) {
  const old = disclosure("历史参考 · V7 主背与加分句", "v8-archive");
  old.append(...host.childNodes);
  const route = section("一套三段结构");
  const steps = element("ol", "v8-steps");
  const first = course.openingStudy ? course.openingStudy.primary.map(({ title }) => title).join("／") + "，另有混合与文字变式"
    : "描述材料 · 图画、图表、图文混合或文字";
  const last = course.endingStudy ? `统一结尾 · ${course.endingStudy.fixedWords} 个固定词，四处填写`
    : "给出回应 · 行动者、具体措施、预期收益、长期目标";
  for (const line of [first, "展开主体 · A 写意义与影响，B 写原因与解释", last]) {
    steps.append(element("li", "", line));
  }
  route.append(steps);
  if (course.wordBudget) route.append(element("p", "v8-caption", `成篇练习 · ${course.wordBudget.range.join("–")} 词`));
  route.append(segmentLegend());
  const bodies = element("div", "v8-two-col");
  for (const [mode, id, note] of [
    ["A", "2023", "先背到第一个情境句，再练第二层作用和综合判断。负面题可对照 2015。"],
    ["B", "2025", "两点各解释一个可能因素。静态比例和双图调查可对照 2026。"],
  ]) {
    const item = course.cases.find((sample) => sample.id === id);
    const body = section(`第二段 ${modeNames[mode]}`);
    body.id = `v8-b-body-${mode.toLowerCase()}`;
    body.dataset.v8Body = mode;
    body.append(element("p", "v8-caption", note));
    if (course.bodyStudy) {
      body.append(element("p", "v8-caption", `${course.wordBudget[`body${mode}`]} 个固定词`));
      appendBodySteps(body, frameSegments(course.templates[`body${mode}`], course.slotLabels), mode, true);
    } else {
      appendBodySteps(body, item.paragraphs[1], mode);
    }
    bodies.append(body);
    register(body.id, () => body);
  }
  const anchors = section("四道题练同一套句法");
  const links = element("div", "v8-links");
  for (const id of course.anchorIds) {
    const item = course.cases.find((sample) => sample.id === id);
    links.append(lessonLink(caseTitle(item), "b-prompts", caseKey(item)));
  }
  anchors.append(links);
  const caution = disclosure("先看单位、材料和动词");
  caution.append(element("p", "", "正负影响可换 benefit 或 consequence。2025 写每百户拥有台数。2026 两图各用各的口径。静态图只写占比。"));
  const firstAndLast = [];
  if (!course.openingStudy) {
    const ending = section("第三段 · 共用行动路线");
    ending.append(frameParagraph(course.templates.endingA, course.slotLabels));
    const alternative = disclosure("图表题的结尾起句");
    alternative.append(frameParagraph(course.templates.endingB, course.slotLabels));
    ending.append(alternative);
    const openers = section("第一段 · 三类入口");
    for (const [label, forms] of openerFamilies) {
      const details = disclosure(label);
      for (const form of forms) details.append(element("h4", "", materialNames[form]), frameParagraph(course.templates.openers[form], course.slotLabels));
      openers.append(details);
    }
    firstAndLast.push(ending, openers);
  }
  host.replaceChildren(route, bodies, ...firstAndLast, anchors, caution, old);
}

function archiveChildren(chapter, label) {
  const archive = disclosure(label, "v8-archive");
  for (const node of [...chapter.children].filter((node) => !node.classList.contains("section-heading"))) archive.append(node);
  chapter.append(archive);
  return archive;
}

function renderTemplates(course) {
  const chapter = document.getElementById("b-templates");
  const old = archiveChildren(chapter, "历史参考 · 旧版母版");
  const guide = element("section", "v8-panel v8-template-guide");
  if (course.openingStudy) {
    const openers = section("第一段 · 两套首段");
    openers.dataset.v8OpeningStudy = "";
    const columns = element("div", "v8-two-col");
    const openerCard = ({ form, title, rule }) => {
      const card = element("article", "v8-essay");
      card.dataset.v8OpeningForm = form;
      card.append(element("h4", "", title), frameParagraph(course.templates.openers[form], openingSlotLabels(course.slotLabels, form)),
        element("p", "v8-caption", rule));
      return card;
    };
    columns.append(...course.openingStudy.primary.map(openerCard));
    const variants = disclosure("图文混合、文字材料与单复数变式", "v8-template-comparison");
    const extra = element("div", "v8-two-col");
    extra.append(...course.openingStudy.variants.map(openerCard));
    variants.append(extra, element("p", "v8-caption", course.openingStudy.grammar));
    openers.append(columns, variants);
    guide.append(openers);
  }
  for (const [mode, ids, keys] of [
    ["A", ["2023", "2015"], ["effectNoun", "effect1", "mechanism1", "effect2"]],
    ["B", ["2025", "2026"], ["phenomenon", "cause1", "effect1", "cause2", "whether2"]],
  ]) {
    const body = section(modeNames[mode], "v8-template-body");
    body.dataset.v8TemplateMode = mode;
    if (course.bodyStudy) {
      body.append(element("p", "v8-caption", `${course.wordBudget[`body${mode}`]} 个固定词`));
      appendBodySteps(body, frameSegments(course.templates[`body${mode}`], course.slotLabels), mode, true);
    } else body.append(frameParagraph(course.templates[`body${mode}`], course.slotLabels));
    const pair = disclosure("看同一语法槽如何换题", "v8-template-comparison");
    const columns = element("div", "v8-two-col");
    for (const id of ids) {
      const item = course.cases.find((sample) => sample.id === id);
      const card = element("article", "v8-panel");
      card.append(element("h4", "", caseTitle(item)), slotList(keys.map((key) => [course.slotLabels[key], item.bodySlots[key]])),
        lessonLink("查看三段实填", "b-prompts", caseKey(item)));
      columns.append(card);
    }
    pair.append(columns);
    if (course.bodyStudy) pair.append(element("p", "v8-caption", course.bodyStudy[mode]));
    body.append(pair);
    guide.append(body);
  }
  if (course.endingStudy) {
    const ending = section(course.endingStudy.title);
    ending.dataset.v8EndingStudy = "";
    ending.append(element("p", "v8-route", `${course.endingStudy.fixedWords} 个固定词 · 四处填写 · 第三句整句背诵`));
    for (const [index, line] of course.templates.endingA.entries()) {
      const step = element("div", "v8-argument-line");
      step.append(element("span", "v8-argument-label", course.endingStudy.sentenceRoles[index]),
        frameParagraph([line], course.slotLabels), element("p", "v8-caption", course.endingStudy.sentenceZh[index]));
      ending.append(step);
    }
    ending.append(element("p", "v8-caption", course.endingStudy.usageZh));
    guide.append(ending);
  }
  old.before(guide);
}

function renderTopics(course, register) {
  if (course.openingStudy) {
    renderV8DTopics(course, register);
    return;
  }
  const chapter = document.getElementById("b-expressions");
  const archive = archiveChildren(chapter, "历史参考 · 旧素材、题例与句库");
  const materials = section("四组主题填充");
  const buttons = element("div", "materials-group-buttons");
  const stage = element("div", "v8-topic-stage");
  function choose(topic) {
    for (const button of buttons.children) button.setAttribute("aria-pressed", String(button.value === topic.id));
    const root = element("section", "v8-topic");
    root.dataset.v8Topic = topic.id;
    root.append(element("h4", "", topic.title));
    const theses = element("ul", "v8-theses");
    theses.append(...topic.thesis.map((idea) => element("li", "", idea)));
    root.append(theses);
    const pair = element("div", "v8-two-col");
    for (const point of topic.packs) {
      const card = element("article", "v8-panel");
      card.append(element("h5", "", point.label), slotList([
        ["观点", point.claim], ["机制", point.mechanism], ["例证", point.example], ["结果", point.result],
      ]));
      pair.append(card);
    }
    root.append(pair);
    const fills = disclosure("子题材、结尾行动和用法边界");
    fills.append(slotList(topic.subtypes), element("h5", "", "可写的行动者"), en(topic.owner.join(" · ")),
      element("h5", "", "可写的具体措施"), en(topic.measures.join(" · ")), element("p", "", topic.limits));
    root.append(fills);
    stage.replaceChildren(root);
    return root;
  }
  for (const topic of course.topicPacks) {
    const button = element("button", "ghost-button", topic.title.split("／")[0]);
    button.type = "button";
    button.value = topic.id;
    button.addEventListener("click", () => choose(topic));
    buttons.append(button);
    register(topicKey(topic), () => choose(topic));
  }
  const quotes = disclosure("可选例证与引语");
  for (const quote of course.quotes) {
    const card = element("article", "v8-panel");
    card.append(en(quote.en), element("p", "", quote.zh), element("p", "v8-caption", quote.use),
      element("p", "v8-caption", quote.risk));
    quotes.append(card);
  }
  materials.append(buttons, stage, quotes);
  archive.before(materials);
  choose(course.topicPacks[0]);

  const topics = document.getElementById("b-topics");
  const oldTopics = archiveChildren(topics, "历史参考 · 六组理由与旧论证链");
  const index = section("按主题查两条论证链");
  const grid = element("div", "v8-two-col");
  for (const topic of course.topicPacks) {
    const card = element("article", "v8-panel");
    card.append(lessonLink(topic.title, "b-expressions", topicKey(topic)),
      element("p", "v8-caption", topic.packs.map((point) => point.label.split(" · ").at(-1)).join(" · ")));
    grid.append(card);
  }
  index.append(grid);
  oldTopics.before(index);
}

function topicDeck(title, topics, render) {
  const panel = section(title);
  const buttons = element("div", "materials-group-buttons");
  const stage = element("div", "v8-topic-stage");
  function choose(topic, selection) {
    for (const button of buttons.children) button.setAttribute("aria-pressed", String(button.value === topic.id));
    const card = render(topic, selection);
    stage.replaceChildren(card);
    return card;
  }
  for (const topic of topics) {
    const button = element("button", "ghost-button", topic.title);
    button.type = "button";
    button.value = topic.id;
    button.addEventListener("click", () => choose(topic));
    buttons.append(button);
  }
  panel.append(buttons, stage);
  choose(topics[0]);
  return { panel, choose };
}

function renderV8DTopics(course, register) {
  const lookup = new Map(course.cases.map((item) => [item.id, item]));
  const expressionChapter = document.getElementById("b-expressions");
  const oldExpressions = archiveChildren(expressionChapter, "历史参考 · 旧素材、题例与句库");
  const expressions = topicDeck(`${course.topicPacks.length} 组主题填充`, course.topicPacks, (topic) => {
    const card = element("section", "v8-panel");
    card.dataset.v8Topic = topic.id;
    card.append(element("h4", "", topic.title), element("p", "v8-caption", topic.scopeZh),
      element("p", "v8-route", topic.why), slotList(topic.slotBank.map(({ slot, zh, en }) => [course.slotLabels[slot], en, zh])),
      element("p", "v8-caption", topic.limits),
      lessonLink("看本主题如何套写", "b-topics", topicExampleKey(topic, topic.caseIds[0])));
    return card;
  });
  const quotes = disclosure("可选例证与引语", "v8-source-note");
  for (const quote of course.quotes) {
    const card = element("article", "v8-panel");
    card.append(element("p", "v8-caption", quote.attribution === "common proverb" ? "常用谚语" : "原创教学句"),
      en(quote.en), element("p", "", quote.zh), element("p", "v8-caption", quote.use), element("p", "v8-caption", quote.risk));
    quotes.append(card);
  }
  expressions.panel.append(quotes);
  oldExpressions.before(expressions.panel);

  const topicChapter = document.getElementById("b-topics");
  const oldTopics = archiveChildren(topicChapter, "历史参考 · 旧论证链");
  const examples = topicDeck("按主题看两条论证怎么写", course.topicPacks, (topic, selectedId) => {
    const card = element("section", "v8-panel");
    card.dataset.v8TopicExamples = topic.id;
    const label = element("h4", "", topic.title);
    const select = element("select", "theme-item-select");
    select.dataset.v8TopicPicker = "";
    select.append(...topic.caseIds.map((id) => new Option(caseTitle(lookup.get(id)), id)));
    select.value = selectedId ?? topic.caseIds[0];
    const picker = createEssayPicker(select, "选择套写例题");
    const exampleStage = element("div", "v8-library-stage");
    function show() {
      const item = lookup.get(select.value);
      const example = topic.readySentences.find(({ caseId }) => caseId === item.id);
      const exampleCard = element("article", "v8-essay");
      exampleCard.dataset.v8ReadyCase = item.id;
      exampleCard.append(element("h5", "", example.topic), element("p", "v8-route", example.routeZh), segmentLegend());
      const [, body, ending] = item.paragraphs;
      for (const [title, sentences] of [
        ["论点一", body.slice(1, 3)],
        ["论点二", body.slice(3, 4)],
        ["具体措施", ending.slice(0, 2)],
      ]) {
        const row = element("section", "v8-argument-line");
        row.append(element("h5", "", title), ...sentences.map((line) => segmentParagraph([line])));
        exampleCard.append(row);
      }
      const full = disclosure("展开完整范文", "v8-inline-example");
      full.append(essayView(course, item));
      exampleCard.append(full, lessonLink("在真题范文中打开", "b-prompts", caseKey(item)));
      exampleStage.replaceChildren(exampleCard);
    }
    select.addEventListener("change", show);
    card.append(label, picker.root, exampleStage);
    show();
    return card;
  });
  oldTopics.before(examples.panel);
  for (const topic of course.topicPacks) {
    register(topicKey(topic), () => expressions.choose(topic));
    for (const caseId of topic.caseIds) register(topicExampleKey(topic, caseId), () => examples.choose(topic, caseId));
  }
}

function renderLibrary(course, { register, selectPrompt, hasPrompt, scrollToReadingStart }) {
  const oldHost = document.querySelector('#b-prompts [data-entity-kind="prompt"]');
  const library = section("按题选范文");
  library.dataset.v8Library = "";
  const papers = course.cases.filter((item) => item.year).sort((a, b) => b.year - a.year);
  const originals = course.cases.filter((item) => !item.year).sort((a, b) => a.priority - b.priority);
  const items = [...papers, ...originals];
  let visible = items;
  const select = element("select", "theme-item-select");
  select.dataset.v8Picker = "";
  const filters = element("div", "v8-mode-filters");
  filters.setAttribute("role", "group");
  filters.setAttribute("aria-label", "按主体模板筛选");
  for (const [mode, title] of [["", "全部"], ...Object.entries(modeNames)]) {
    if (mode && !items.some((item) => item.mode === mode)) continue;
    const button = element("button", "ghost-button", title);
    button.type = "button";
    button.dataset.v8ModeFilter = mode;
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") !== "true") setMode(mode);
    });
    filters.append(button);
  }
  const picker = createEssayPicker(select, "选择范文");
  const stage = element("div", "v8-library-stage");
  const position = element("span", "v8-case-position");
  position.setAttribute("aria-live", "polite");
  const top = makePager("顶部", picker.root);
  const bottom = makePager("底部", position);
  library.append(filters, top.nav);
  oldHost.classList.add("v8-synced-prompts");
  oldHost.before(library, stage);
  oldHost.after(bottom.nav);

  function showCase(index) {
    const item = visible[index];
    if (!item) return null;
    stage.replaceChildren();
    select.selectedIndex = index;
    picker.sync();
    position.textContent = `${index + 1} / ${visible.length}`;
    for (const { previous, next } of [top, bottom]) {
      previous.disabled = index === 0;
      next.disabled = index === visible.length - 1;
    }
    const id = v8PromptId(item);
    oldHost.hidden = !(id && hasPrompt(id));
    if (!oldHost.hidden) return selectPrompt(id);
    const essay = essayView(course, item);
    stage.append(essay);
    return essay;
  }

  function setMode(mode, selectedId = select.value) {
    visible = mode ? items.filter((item) => item.mode === mode) : items;
    for (const button of filters.children) {
      button.setAttribute("aria-pressed", String(button.dataset.v8ModeFilter === mode));
    }
    select.replaceChildren();
    for (const [title, cases] of [
      ["历年真题", visible.filter((item) => item.year)],
      ["原创模拟", visible.filter((item) => !item.year)],
    ]) {
      if (!cases.length) continue;
      const group = element("optgroup");
      group.label = title;
      group.append(...cases.map((item) => new Option(caseTitle(item), item.id)));
      select.append(group);
    }
    return showCase(Math.max(0, visible.findIndex((item) => item.id === selectedId)));
  }

  function openCase(item) {
    const index = visible.indexOf(item);
    return index >= 0 ? showCase(index) : setMode("", item.id);
  }

  function makePager(locationLabel, center) {
    const nav = element("nav", "v8-case-pager");
    nav.setAttribute("aria-label", `真题范文${locationLabel}翻篇`);
    nav.dataset.v8CasePager = locationLabel === "顶部" ? "top" : "bottom";
    const previous = pageButton("上一篇", -1);
    const next = pageButton("下一篇", 1);
    nav.append(previous, center, next);
    return { nav, previous, next };
  }

  function pageButton(label, step) {
    const button = element("button", "entity-page-button", label);
    button.type = "button";
    button.addEventListener("click", () => {
      const index = select.selectedIndex + step;
      if (!visible[index]) return;
      showCase(index);
      picker.trigger.focus({ preventScroll: true });
      scrollToReadingStart(library);
    });
    return button;
  }

  select.addEventListener("change", () => showCase(select.selectedIndex));
  for (const item of items) register(caseKey(item), () => openCase(item));
  setMode("", "2023");
  return (id) => {
    const item = items.find((candidate) => v8PromptId(candidate) === id);
    if (item) openCase(item);
  };
}

export function renderV8Course(course, options) {
  const host = document.querySelector('#b-core [data-writing-overlay="core-transfer"]');
  renderCore(course, host, options.register);
  renderTemplates(course);
  renderTopics(course, options.register);
  return renderLibrary(course, options);
}

export function v8SearchItems(course) {
  if (!course) return [];
  const item = (anchor, id, title, summary, text, type) => ({
    part: "B", anchor, overlayChapterId: id, title, summary, type, searchText: `${title} ${text}`.toLocaleLowerCase("zh-CN"),
  });
  return [
    ...Object.entries(modeNames).map(([mode, name]) =>
      item("b-core", `v8-b-body-${mode.toLowerCase()}`, `V8 母版 ${name}`, "五句连续英文主体", `V8母版${mode} ${JSON.stringify(course.templates[`body${mode}`])}`, "主背")),
    ...course.topicPacks.map((topic) =>
      item("b-expressions", topicKey(topic), topic.title, topic.scopeZh ?? "两条论证链与英文填充",
        topic.slotBank ? `${topic.scopeZh} ${topic.why} ${JSON.stringify(topic.slotBank)}` : JSON.stringify(topic), "主题素材")),
    ...course.topicPacks.flatMap((topic) => (topic.readySentences ?? []).map((example) =>
      item("b-topics", topicExampleKey(topic, example.caseId), `${topic.title} · ${example.topic}`, example.routeZh,
        `${example.routeZh} ${example.point1} ${example.point2} ${example.measure}`, "主题套写"))),
    ...course.cases.map((sample) =>
      item("b-prompts", caseKey(sample), caseTitle(sample), sample.routeZh, JSON.stringify(sample), sample.year ? "真题 · V8 套用" : "原创模拟")),
  ];
}
