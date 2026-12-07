import { createEssayPicker } from "./writing-essay-picker.js";
import { segmentLegend, segmentParagraph } from "./writing-v8-course.js";
import { predictionFunctions, predictionMaterials, predictionModes } from "./writing-predictions-data.js";

function element(tag, className = "", value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function english(value, className = "v8-en") {
  const paragraph = element("p", className, value);
  paragraph.lang = "en";
  return paragraph;
}

function details(title, className) {
  const node = element("details", `study-details v8-details ${className}`);
  node.append(element("summary", "", title));
  return node;
}

function externalLink(title, url, context) {
  const link = element("a", "v8-lesson-link", title);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  if (context) link.title = context;
  return link;
}

function essayLine(line) {
  return segmentParagraph([line.map((part) => part.type === "prepared" ? { ...part, type: "fill" } : part)]);
}

function drawing(markup, label) {
  const image = element("img", "prediction-drawing");
  image.alt = label;
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  return image;
}

function chartFigure(chart) {
  const figure = element("figure", "prediction-figure");
  figure.append(element("figcaption", "", chart.title), drawing(chart.svgMarkup, chart.title));
  const scroll = element("div", "matrix-wrap prediction-table");
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", `${chart.title}数据表`);
  const table = element("table");
  table.append(element("caption", "", `模拟数据 · 单位：${chart.unit}`));
  const head = table.createTHead().insertRow();
  const columns = chart.series.length ? chart.series : ["数值"];
  for (const label of ["项目", ...columns]) {
    const cell = element("th", "", label);
    cell.scope = "col";
    head.append(cell);
  }
  const body = table.createTBody();
  const data = chart.series.length ? chart.values : [chart.values];
  for (const [index, label] of chart.labels.entries()) {
    const row = body.insertRow();
    const cell = element("th", "", label);
    cell.scope = "row";
    row.append(cell, ...data.map((series) => element("td", "", series[index])));
  }
  scroll.append(table);
  figure.append(scroll);
  return figure;
}

function materialsFor(material) {
  const box = element("div", "prediction-material");
  if (material.kind === "text") {
    box.append(element("h4", "", "文字材料"), english(material.text, "v8-en prediction-lines"));
    return box;
  }
  if (material.title) box.append(element("h4", "", material.title));
  if (material.panels?.length) {
    const panels = element("div", "prediction-figures prediction-panels");
    for (const panel of material.panels) {
      const figure = element("figure", "prediction-figure");
      figure.append(drawing(panel.svgMarkup, panel.scene),
        element("figcaption", "", panel.caption), element("p", "prediction-dialogue", `“${panel.speech}”`));
      panels.append(figure);
    }
    box.append(panels);
  }
  if (material.charts?.length) {
    const charts = element("div", "prediction-figures");
    charts.append(...material.charts.map(chartFigure));
    box.append(charts);
  }
  return box;
}

function supplementPanel(course) {
  const panel = details("体裁补充 · 会议纪要、感谢邀请、道歉补救、申请", "prediction-supplements");
  for (const { title, frames, note } of Object.values(course.supplements)) {
    const card = element("section", "v8-panel");
    card.append(element("h3", "", title), element("p", "", note));
    for (const frame of frames) {
      const parts = frame.split(/(\[[^\]]+\])/gu).filter(Boolean).map((part) => ({
        type: part.startsWith("[") ? "fill" : "fixed", text: part,
      }));
      card.append(essayLine(parts));
    }
    panel.append(card);
  }
  return panel;
}

function predictionLink(item, part) {
  const link = element("a", "v8-lesson-link", `查看对照题 · ${item.title}`);
  link.href = `?lesson=${encodeURIComponent(item.id)}#${part.toLowerCase()}-predictions`;
  link.dataset.v8Lesson = item.id;
  return link;
}

function answerFor(course, item, part, lookup) {
  const answer = details("展开参考答案 · 范文、构思与词块", "prediction-answer");
  answer.append(element("p", "v8-caption", `正文 ${item.wordCount} 词 · 固定 ${item.fixedWords} · 填充 ${item.fillWords}`), segmentLegend());
  const essay = element("div", "prediction-essay-body v8-essay");
  const paragraphs = part === "A" ? item.paragraphs.map((line) => [line]) : item.paragraphs;
  if (part === "A") essay.append(english(item.greeting, "v8-en prediction-lines"));
  const titles = part === "A" ? ["第一段", "第二段", "第三段"] : ["第一段 · 描述材料", "第二段 · 论证", "第三段 · 回应"];
  for (const [index, paragraph] of paragraphs.entries()) {
    const block = element("section", "v8-essay-paragraph");
    block.append(element("h5", "", titles[index]), ...paragraph.map(essayLine));
    essay.append(block);
  }
  if (part === "A") essay.append(english(item.signoff, "v8-en prediction-lines"));
  answer.append(essay);
  const plan = element("div", "v8-two-col");
  const outline = element("section", "v8-panel");
  const steps = element("ol", "prediction-steps");
  steps.append(...item.routeZh.map((step) => element("li", "", step)));
  outline.append(element("h4", "", "中文构思"), steps);
  const phrases = element("section", "v8-panel");
  const terms = element("dl", "v8-slot-list");
  for (const phrase of item.phrases) {
    const words = element("dd", "v8-fill", phrase.en);
    words.lang = "en";
    terms.append(element("dt", "", phrase.zh), words);
  }
  phrases.append(element("h4", "", "主题词块"), terms);
  plan.append(outline, phrases);
  answer.append(plan, element("p", "v8-route", item.riskZh));
  if (part === "B") {
    if (item.materialForm === "text") {
      const stance = course.textStance;
      answer.append(element("p", "v8-caption", `${stance.en}（${stance.zh}）${stance.usage}`));
    }
    const points = details("两条论点与同模板迁移", "v8-slot-guide");
    const body = item.paragraphs[1];
    for (const [index, point] of item.readyPoints.entries()) {
      const row = element("section", "v8-argument-line");
      row.append(element("h5", "", point.zh), ...(index === 0 ? body.slice(1, 3) : body.slice(3, 4)).map(essayLine));
      points.append(row);
    }
    const linked = lookup.get(item.transfer.caseId);
    points.append(element("h4", "", `同句架 · ${item.transfer.sameFrame}`),
      element("p", "", item.transfer.zh), essayLine(linked.paragraphs[1][1]), predictionLink(linked, part));
    answer.append(points);
  }
  return answer;
}

function questionCard(course, item, part, lookup) {
  const article = element("article", "v8-essay prediction-case");
  article.dataset.predictionCase = item.id;
  const heading = element("h3", "", item.title);
  const labels = part === "A" ? [predictionFunctions[item.module]] : [predictionMaterials[item.materialForm], predictionModes[item.mode]];
  labels.push(item.topic, item.priority === 1 ? "优先练习" : "补充练习");
  article.append(heading, element("p", "v8-caption", labels.join(" · ")));
  const prompt = element("section", "exam-directions prediction-prompt");
  prompt.append(element("h4", "", "模拟题面"), english(item.prompt, "exam-directions-en"));
  if (item.directions) prompt.append(english(item.directions, "exam-directions-en"));
  article.append(prompt);
  if (item.material) article.append(materialsFor(item.material));
  const sources = element("div", "prediction-sources");
  sources.append(element("p", "v8-caption", item.sourceStatus));
  for (const ref of item.sourceRefs) {
    const source = course.sources[ref];
    const row = element("div", "prediction-source-line");
    row.append(externalLink(source.name, source.url, source.kind));
    if (source.officialConfirmation) row.append(externalLink("出版消息", source.officialConfirmation));
    row.append(element("span", "v8-caption", source.kind));
    sources.append(row);
  }
  const answer = answerFor(course, item, part, lookup);
  article.append(sources, answer);
  return { article, answer };
}

export function renderPredictions(course, part, { register, scrollToReadingStart }) {
  const host = document.querySelector(`#${part.toLowerCase()}-predictions [data-prediction-host]`);
  if (!host) return;
  const cases = [...course[`cases${part}`]].sort((a, b) => a.priority - b.priority);
  const lookup = new Map(cases.map((item) => [item.id, item]));
  const library = element("section", "v8-panel prediction-library");
  library.append(element("h3", "", `${course.exam} · ${cases.length} 道原创模拟`),
    element("p", "v8-caption", course.sourcePolicy));
  const filters = element("div", "prediction-filters");
  const options = part === "A" ? [["module", "交际功能", Object.entries(predictionFunctions)]]
    : [["materialForm", "材料形式", Object.entries(predictionMaterials)], ["mode", "主体模板", Object.entries(predictionModes)]];
  options.push(["topic", "主题", [...new Set(cases.map((item) => item.topic))].map((topic) => [topic, topic])]);
  const filterInputs = options.map(([key, label, values]) => {
    const select = element("select", "theme-item-select");
    select.dataset.predictionFilter = key;
    select.append(new Option("全部", ""), ...values.map(([id, name]) => new Option(name, id)));
    const field = element("label", "v8-field");
    field.append(element("span", "", label), select);
    filters.append(field);
    return { select, key };
  });
  const chooser = element("select", "theme-item-select");
  chooser.dataset.predictionPicker = "";
  const picker = createEssayPicker(chooser, "选择模拟题");
  const toggle = element("button", "ghost-button", "展开全部参考答案");
  toggle.type = "button";
  toggle.dataset.predictionToggle = "";
  toggle.title = "切换题目时也显示参考答案";
  toggle.setAttribute("aria-pressed", "false");
  const stage = element("div", "prediction-stage");
  const pageCount = element("span", "v8-case-position");
  pageCount.setAttribute("aria-live", "polite");
  const top = pager("顶部", picker.root);
  const bottom = pager("底部", pageCount);
  library.append(filters, top.nav, toggle);
  if (part === "A") library.append(supplementPanel(course));
  host.replaceChildren(library, stage, bottom.nav);

  let visible = cases;
  let currentAnswer = null;
  let currentId = null;
  let allAnswers = false;
  const answerStates = new Map();

  function pager(where, center) {
    const nav = element("nav", "v8-case-pager prediction-pager");
    nav.dataset.predictionPager = where === "顶部" ? "top" : "bottom";
    nav.setAttribute("aria-label", `模拟题${where}翻页`);
    const previous = pageButton("上一题", -1);
    const next = pageButton("下一题", 1);
    nav.append(previous, center, next);
    return { nav, previous, next };
  }

  function pageButton(label, step) {
    const button = element("button", "entity-page-button", label);
    button.type = "button";
    button.addEventListener("click", () => {
      if (!show(chooser.selectedIndex + step)) return;
      picker.trigger.focus({ preventScroll: true });
      scrollToReadingStart(library);
    });
    return button;
  }

  function show(index) {
    if (currentAnswer) answerStates.set(currentId, currentAnswer.open);
    const item = visible[index];
    chooser.selectedIndex = item ? index : -1;
    picker.sync();
    pageCount.textContent = item ? `${index + 1} / ${visible.length}` : "0 / 0";
    for (const { previous, next } of [top, bottom]) {
      previous.disabled = !item || index === 0;
      next.disabled = !item || index === visible.length - 1;
    }
    if (!item) {
      currentAnswer = currentId = null;
      stage.replaceChildren(element("p", "empty-state", "当前筛选下没有题目。"));
      return null;
    }
    const { article, answer } = questionCard(course, item, part, lookup);
    answer.open = answerStates.get(item.id) ?? allAnswers;
    currentAnswer = answer;
    currentId = item.id;
    stage.replaceChildren(article);
    return article;
  }

  function refresh(preferred = chooser.value) {
    visible = cases.filter((item) => filterInputs.every(({ select, key }) => !select.value || item[key] === select.value));
    chooser.replaceChildren(...visible.map((item) => new Option(item.title, item.id)));
    return show(Math.max(0, visible.findIndex((item) => item.id === preferred)));
  }

  chooser.addEventListener("change", () => show(chooser.selectedIndex));
  for (const { select } of filterInputs) select.addEventListener("change", () => refresh());
  toggle.addEventListener("click", () => {
    allAnswers = !allAnswers;
    answerStates.clear();
    if (currentAnswer) currentAnswer.open = allAnswers;
    toggle.textContent = allAnswers ? "收起全部参考答案" : "展开全部参考答案";
    toggle.setAttribute("aria-pressed", String(allAnswers));
  });
  for (const item of cases) register(item.id, () => {
    const index = visible.indexOf(item);
    if (index >= 0) return show(index);
    for (const { select } of filterInputs) select.value = "";
    return refresh(item.id);
  });
  refresh();
}

export function predictionSearchItems(course, part) {
  if (!course) return [];
  return course[`cases${part}`].map((item) => ({
    part, anchor: `${part.toLowerCase()}-predictions`, overlayChapterId: item.id,
    title: item.title, summary: `${item.topic} · ${item.routeZh[0]}`, type: "考前原创模拟",
    searchText: `${item.title} ${item.topic} ${item.prompt} ${item.routeZh.join(" ")} ${item.phrases.map(({ en, zh }) => en + " " + zh).join(" ")}`.toLocaleLowerCase("zh-CN"),
  }));
}
