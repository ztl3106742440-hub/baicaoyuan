export const FINAL_SPRINT_FORMAT = "baicaoyuan-writing-final-sprint";

const modeTitles = {
  A: { A: "A · 邀请", B: "B · 建议", C: "C · 招募", D: "D · 回复", N: "N · 通知", R: "R · 推荐" },
  B: { A: "A · 意义与影响", B: "B · 现象与原因" },
};
const materialTitles = {
  picture: "图画", contrast: "对照图画", trend: "趋势图表", static: "静态图表",
  dual: "双图表", mixed: "图文混合", text: "文字材料",
};
const segmentTypes = ["fixed", "task", "prepared"];
const text = (value) => typeof value === "string" && Boolean(value.trim());
const strings = (value) => Array.isArray(value) && value.length > 0 && value.every(text);
const plain = (paragraph) => paragraph.map(({ text }) => text).join("");
const isSegments = (paragraph) => Array.isArray(paragraph) && paragraph.length > 0 &&
  paragraph.every((item) => segmentTypes.includes(item?.type) && typeof item.text === "string" && item.text.length);
const hasParagraphs = (paragraphs, count) => Array.isArray(paragraphs) && paragraphs.length === count && paragraphs.every(isSegments);

export function validateFinalSprint(data) {
  if (data?.format !== FINAL_SPRINT_FORMAT || data.schemaVersion !== 1 ||
      !segmentTypes.every((type) => text(data.legend?.[type]))) throw new Error("终冲刺教材版本不匹配");
  if (!Array.isArray(data.plan?.days) || data.plan.days.length !== 4 ||
      !data.plan.days.every(({ date, task, minutes }) => [date, task].every(text) && Number.isInteger(minutes) && minutes > 0) ||
      data.plan.days.reduce((sum, day) => sum + day.minutes, 0) !== data.plan.minutes) throw new Error("复习安排不完整");
  for (const part of ["A", "B"]) {
    const group = data[`part${part}`];
    if (!Array.isArray(group?.cases) || group.cases.length !== 19 || !strings(group.coreIds) ||
        !strings(group.decision) || !Array.isArray(group.modules)) throw new Error(`${part} 部分不完整`);
    const ids = new Set(group.cases.map((item) => item.id));
    if (ids.size !== 19 || new Set(group.coreIds).size !== group.coreIds.length ||
        !group.coreIds.every((id) => ids.has(id))) throw new Error(`${part} 部分题号或母版引用无效`);
    const years = group.cases.filter(({ kind }) => kind === "past-paper").map(({ year }) => year).sort((a, b) => a - b);
    if (years.length !== 17 || years.some((year, index) => year !== 2010 + index)) throw new Error(`${part} 部分年份不完整`);
    for (const item of group.cases) {
      const minimum = part === "A" ? 86 : 160;
      const maximum = part === "A" ? 114 : 200;
      if (!/^[ab]-[a-z0-9-]+$/u.test(item.id) || !item.id.startsWith(part.toLowerCase() + "-") ||
          ![item.title, item.taskZh, item.routeZh, item.source].every(text) ||
          !Object.hasOwn(modeTitles[part], item.mode) || !["past-paper", "original"].includes(item.kind) ||
          (item.kind === "original" && item.year != null) ||
          !hasParagraphs(item.paragraphs, 3) || !strings(item.plainParagraphs) || item.plainParagraphs.length !== 3 ||
          !item.paragraphs.every((paragraph, index) => plain(paragraph) === item.plainParagraphs[index]) ||
          !Number.isInteger(item.wordCount) || item.wordCount < minimum || item.wordCount > maximum ||
          (item.paragraphsZh && (!strings(item.paragraphsZh) || item.paragraphsZh.length !== 3)) ||
          (part === "A" && ![item.greeting, item.signoff].every(text)) ||
          (part === "B" && !Object.hasOwn(materialTitles, item.materialForm))) throw new Error(`范文不完整：${item.id}`);
    }
    if (part === "A") {
      const { primaryIds, specialistIds, variantIds } = group;
      if (![primaryIds, specialistIds, variantIds].every((items) => strings(items) && items.length === 2) ||
          [...primaryIds, ...specialistIds, ...variantIds].join() !== group.coreIds.join() ||
          group.modules.length !== 5 || !group.modules.every((item) => [item.title, item.scopeZh].every(text) &&
            Array.isArray(item.rows) && item.rows.length && item.rows.every((row) =>
              [row.scene, row.en1, row.en2, row.zh1, row.zh2].every(text)))) throw new Error("小作文母版或迁移不完整");
    } else if (group.coreIds.length !== 2 || group.modules.length !== 12 || !group.modules.every((item) =>
        Object.hasOwn(modeTitles.B, item.mode) && ["S", "A"].includes(item.priority) && ids.has(item.caseId) &&
        [item.title, item.scopeZh, item.swapZh].every(text) && hasParagraphs(item.paragraphs, 2) &&
        strings(item.zh) && item.zh.length === 2) || !Array.isArray(group.opening) ||
        !group.opening.every((item) => [item.id, item.title, item.note].every(text) &&
          (!item.caseId || ids.has(item.caseId)) && (item.id === "mixed" ? hasParagraphs(item.paragraphs, 3) :
            hasParagraphs(item.paragraphs, 1))) ||
        ![group.ending?.note, group.ending?.optional, group.ending?.optionalB].every(text)) {
      throw new Error("大作文母版或迁移不完整");
    }
  }
  if (!Array.isArray(data.vocab) || data.vocab.length !== 24 ||
      data.vocab.filter(({ priority }) => priority === "S").length !== 10 ||
      !data.vocab.every((item) => ["S", "A"].includes(item.priority) &&
        [item.simple, item.upgrade, item.zh, item.collocation, item.collocationZh].every(text))) throw new Error("共用词汇不完整");
  return data;
}

export function getFinalSprint(overlays = []) {
  const items = overlays.filter((overlay) => overlay?.format === FINAL_SPRINT_FORMAT);
  if (items.length !== 1) throw new Error("未找到唯一的终冲刺教材");
  return validateFinalSprint(items[0]);
}

function element(tag, className = "", value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function note(value, kind = "note") {
  return element("p", `bcf-${kind}`, value);
}

function english(paragraph, kind = "") {
  const node = element("p", `bcf-en ${kind}`);
  node.lang = "en";
  if (typeof paragraph === "string") node.textContent = paragraph;
  else node.append(...paragraph.map(({ text: value, type }) => element("span", `bcf-${type}`, value)));
  return node;
}

function disclosure(label, open = false) {
  const node = element("details", "study-details bcf-detail");
  node.open = open;
  node.append(element("summary", "", label));
  return node;
}

function button(label, activate) {
  const node = element("button", "ghost-button", label);
  node.type = "button";
  node.addEventListener("click", activate);
  return node;
}

function chapter(id, number, title) {
  const section = element("section", "learning-section");
  section.id = id;
  section.hidden = true;
  const header = element("header", "section-heading");
  header.append(element("span", "section-number", String(number).padStart(2, "0")), element("h2", "", title));
  section.append(header);
  return section;
}

function legend(data) {
  const row = element("p", "bcf-legend");
  row.append(...segmentTypes.map((type) => element("span", `bcf-${type}`, data.legend[type])));
  return row;
}

function caseTitle(item) {
  return item.year ? `${item.year} · ${item.title}` : item.title;
}

export function finalSprintAnchor(data, part, id) {
  if (id?.startsWith("vocab-")) return "writing-vocab";
  const group = data[`part${part}`];
  return `${part.toLowerCase()}-${group.coreIds.includes(id) ? "templates" : "prompts"}`;
}

function caseLink(data, part, item, label) {
  const link = element("a", "bcf-link", label);
  link.dataset.finalSprintLesson = item.id;
  link.href = `?lesson=${encodeURIComponent(item.id)}#${finalSprintAnchor(data, part, item.id)}`;
  return link;
}

async function copyText(value) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(value);
      return;
    } catch {}
  }
  const focused = document.activeElement;
  const input = element("textarea", "bcf-copy-buffer");
  input.value = value;
  input.readOnly = true;
  document.body.append(input);
  try {
    input.select();
    if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
  } finally {
    input.remove();
    focused?.focus({ preventScroll: true });
  }
}

function essay(item, mode, { caption, originalPaper, reviewControl } = {}) {
  const article = element("article", "bcf-essay");
  article.dataset.finalSprintCase = item.id;
  article.append(element("h3", "", caseTitle(item)),
    note([mode, caption, item.kind === "original" ? "原创模拟" : "真题示范", `${item.wordCount} 词`].filter(Boolean).join(" · "), "meta"),
    note(item.taskZh), note(item.routeZh, "route"));
  const original = originalPaper?.(item);
  if (original) article.append(original);
  const paper = element("div", "bcf-paper");
  if (item.greeting) paper.append(english(item.greeting, "bcf-address"));
  paper.append(...item.paragraphs.map((paragraph) => english(paragraph)));
  if (item.signoff) paper.append(english(item.signoff, "bcf-signoff"));
  article.append(paper);
  const actions = element("div", "bcf-actions");
  const value = [item.greeting, ...item.plainParagraphs, item.signoff].filter(Boolean).join("\n\n");
  const copy = button("复制全文", async () => {
    try {
      await copyText(value);
      copy.textContent = "已复制";
    } catch {
      copy.textContent = "请长按正文复制";
    }
  });
  const mask = button("遮住英文", () => {
    const hidden = paper.classList.toggle("bcf-hidden-en");
    paper.setAttribute("aria-hidden", String(hidden));
    mask.setAttribute("aria-pressed", String(hidden));
    mask.textContent = hidden ? "显示英文" : "遮住英文";
  });
  mask.setAttribute("aria-pressed", "false");
  actions.append(copy, mask);
  article.append(actions);
  if (item.paragraphsZh) {
    const translation = disclosure("中文译意");
    translation.append(...item.paragraphsZh.map((line) => note(line, "zh")));
    article.append(translation);
  }
  if (item.notesZh) article.append(note(item.notesZh));
  const review = reviewControl?.(item);
  if (review) article.append(review);
  return article;
}

function corePanel(data, part, group, lookup, options) {
  const host = chapter(part.toLowerCase() + "-templates", 1, "核心母版");
  host.append(legend(data));
  const plan = disclosure("四天复习安排 · 180 分钟");
  plan.append(...data.plan.days.map(({ date, minutes, task }) => note(`${date} · ${minutes} 分钟 · ${task}`)));
  plan.append(...group.decision.map((line) => note(line)));
  host.append(plan);
  for (const id of group.coreIds) {
    const item = lookup.get(id);
    const primary = part === "B" || group.primaryIds.includes(id);
    const caption = primary ? "完整主背" : group.specialistIds.includes(id) ? "主体优先" : "短变式";
    const name = modeTitles[part][item.mode];
    const card = essay(item, name, { ...options, caption });
    if (primary) host.append(card);
    else {
      const wrapper = disclosure(`${name} · ${caption} · ${item.title}`);
      wrapper.append(card);
      host.append(wrapper);
    }
  }
  if (part === "B") {
    const variants = disclosure("首段变式与结尾可选句");
    for (const opening of group.opening) {
      const panel = element("section", "bcf-subcard");
      panel.append(element("h3", "", opening.title), note(opening.note));
      if (group.coreIds.includes(opening.caseId)) panel.append(caseLink(data, part, lookup.get(opening.caseId), "查看上方完整母版"));
      else {
        panel.append(...opening.paragraphs.map((paragraph) => english(paragraph)));
        if (opening.caseId) panel.append(caseLink(data, part, lookup.get(opening.caseId), "查看双图表范文"));
      }
      variants.append(panel);
    }
    variants.append(element("h3", "", "结尾与综合判断"), note(group.ending.note),
      english(group.ending.optional), english(group.ending.optionalB));
    host.append(variants);
  }
  return host;
}

function modulesPanel(data, part, group, lookup) {
  const host = chapter(part.toLowerCase() + "-topics", 3, "成品迁移");
  host.append(note("先背核心母版。遇到题意不合适时，按主题换一组论证或表达。"), legend(data));
  if (part === "B") {
    for (const [mode, label] of Object.entries(modeTitles.B)) {
      const items = group.modules.filter((item) => item.mode === mode);
      const section = disclosure(`${label} · ${items.length} 组`);
      for (const item of [...items].sort((a, b) => Number(b.priority === "S") - Number(a.priority === "S"))) {
        const panel = disclosure(`${item.priority} · ${item.title}｜${item.scopeZh}`);
        item.paragraphs.forEach((paragraph, index) => panel.append(english(paragraph), note(item.zh[index], "zh")));
        panel.append(note(item.swapZh), caseLink(data, part, lookup.get(item.caseId), "查看对应范文"));
        section.append(panel);
      }
      host.append(section);
    }
  } else {
    for (const item of group.modules) {
      const panel = disclosure(`${item.title}｜${item.scopeZh}`);
      for (const row of item.rows) {
        const section = element("section", "bcf-subcard");
        section.append(element("h3", "", row.scene), english([{ type: "prepared", text: row.en1 }]), note(row.zh1, "zh"),
          english([{ type: "prepared", text: row.en2 }]), note(row.zh2, "zh"));
        panel.append(section);
      }
      host.append(panel);
    }
  }
  return host;
}

function filterSelect(label, options, key) {
  const select = element("select", "theme-item-select");
  select.dataset.finalSprintFilter = key;
  select.setAttribute("aria-label", label);
  select.append(new Option(label, ""), ...Object.entries(options).map(([value, name]) => new Option(name, value)));
  return select;
}

function libraryPanel(data, part, group, options) {
  const host = chapter(part.toLowerCase() + "-prompts", 2, "真题与模拟");
  host.append(legend(data));
  const controls = element("div", "bcf-toolbar");
  const search = element("input", "bcf-input");
  search.type = "search";
  search.placeholder = "搜索年份、主题或英文";
  search.setAttribute("aria-label", "搜索本章范文");
  const mode = filterSelect(part === "A" ? "全部交际功能" : "全部主体模板", modeTitles[part], "mode");
  const material = part === "B" ? filterSelect("全部材料形式", materialTitles, "material") : null;
  controls.append(search, mode);
  if (material) controls.append(material);
  const empty = element("p", "empty-state", "没有匹配的范文。");
  const results = element("div", "bcf-library");
  host.append(controls, results, empty);
  const cards = [...group.cases].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)).map((item) => {
    const label = modeTitles[part][item.mode];
    const card = disclosure(`${caseTitle(item)}｜${label} · ${item.wordCount} 词`);
    card.dataset.finalSprintLibraryCase = item.id;
    if (group.coreIds.includes(item.id)) {
      card.append(note(item.taskZh), caseLink(data, part, item, "打开核心母版中的范文"));
    } else card.append(essay(item, label, options));
    results.append(card);
    return { card, item, searchText: `${caseTitle(item)} ${item.taskZh} ${item.plainParagraphs.join(" ")}`.toLocaleLowerCase("zh-CN") };
  });
  const update = () => {
    const query = search.value.trim().toLocaleLowerCase("zh-CN");
    const year = /^\d{4}$/u.test(query) ? Number(query) : null;
    for (const { card, item, searchText } of cards) {
      const matchesQuery = year === null ? searchText.includes(query) : item.year === year;
      card.hidden = Boolean((mode.value && item.mode !== mode.value) ||
        (material?.value && item.materialForm !== material.value) || !matchesQuery);
    }
    empty.hidden = cards.some(({ card }) => !card.hidden);
  };
  search.addEventListener("input", update);
  mode.addEventListener("change", update);
  material?.addEventListener("change", update);
  update();
  return host;
}

function vocabPanel(data) {
  const host = chapter("writing-vocab", 4, "词汇升级");
  for (const priority of ["S", "A"]) {
    const items = data.vocab.map((item, index) => ({ item, index })).filter(({ item }) => item.priority === priority);
    const group = disclosure(`${priority} 级 · ${priority === "S" ? "优先掌握" : "有空浏览"} ${items.length} 组`, priority === "S");
    for (const { item, index } of items) {
      const row = element("div", "bcf-vocab-row");
      row.dataset.finalSprintVocab = `vocab-${index}`;
      const next = element("div");
      next.append(english(item.upgrade, "bcf-prepared"), note(item.zh, "zh"),
        english(item.collocation, "bcf-collocation"), note(item.collocationZh, "zh"));
      row.append(english(item.simple), next);
      group.append(row);
    }
    host.append(group);
  }
  return host;
}

export function mountFinalSprint(host, data, { part, ...options }) {
  const group = data[`part${part}`];
  const lookup = new Map(group.cases.map((item) => [item.id, item]));
  host.classList.add("bcf-root");
  host.replaceChildren(corePanel(data, part, group, lookup, options), libraryPanel(data, part, group, options),
    modulesPanel(data, part, group, lookup), ...(part === "B" ? [vocabPanel(data)] : []));
  return [...host.children];
}

export function finalSprintSearchItems(data) {
  const essays = ["A", "B"].flatMap((part) => data[`part${part}`].cases.map((item) => ({
    part, anchor: finalSprintAnchor(data, part, item.id), lessonId: item.id,
    title: caseTitle(item), summary: item.taskZh, type: item.kind === "past-paper" ? "真题范文" : "原创模拟",
    searchText: `${caseTitle(item)} ${item.taskZh} ${item.routeZh} ${item.plainParagraphs.join(" ")}`.toLocaleLowerCase("zh-CN"),
  })));
  return essays.concat(data.vocab.map((item, index) => ({
    part: "B", anchor: "writing-vocab", lessonId: `vocab-${index}`,
    title: item.upgrade, summary: item.zh, type: "写作词汇",
    searchText: `${item.simple} ${item.upgrade} ${item.zh} ${item.collocation} ${item.collocationZh}`.toLocaleLowerCase("zh-CN"),
  })));
}

export function revealFinalSprintCase(host, id) {
  const selector = CSS.escape(id);
  const target = host.querySelector(`[data-final-sprint-case="${selector}"], [data-final-sprint-vocab="${selector}"]`);
  if (!target) return null;
  const hiddenRow = target.closest("[data-final-sprint-library-case][hidden]");
  if (hiddenRow) {
    const chapterNode = hiddenRow.closest(".learning-section");
    for (const filter of chapterNode.querySelectorAll(".bcf-toolbar :is(input,select)")) filter.value = "";
    chapterNode.querySelector("input").dispatchEvent(new Event("input"));
  }
  for (let parent = target.parentElement; parent && parent !== host; parent = parent.parentElement) {
    if (parent.matches("details")) parent.open = true;
  }
  return target;
}
