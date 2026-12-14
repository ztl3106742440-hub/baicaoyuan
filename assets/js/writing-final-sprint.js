export const FINAL_SPRINT_FORMAT = "baicaoyuan-writing-final-sprint";

const modes = {
  A: { A: "邀请", B: "建议", C: "招募", D: "回复／说明", N: "通知", R: "推荐", M: "会议纪要" },
  B: { A: "意义与影响", B: "现象与原因" },
};
const forms = {
  picture: "图画", trend: "趋势图表", static: "静态调查", dual: "双图表",
  mixed: "图文混合", chart: "图表", text: "文字材料", contrast: "对比图",
};
const views = { full: "完整范文", fill: "只看填充", zh: "中文速记" };
const types = ["fixed", "task", "prepared"];
const sourceText = (paragraph) => paragraph.map(({ text }) => text).join("");
const text = (value) => typeof value === "string" && Boolean(value.trim());
const validSegments = (paragraph) => Array.isArray(paragraph) && paragraph.length > 0 &&
  paragraph.every((segment) => types.includes(segment?.type) && typeof segment.text === "string" && segment.text.length > 0);
const validChinese = (items) => Array.isArray(items) && items.length === 3 && items.every(text);
const vocabFields = ["simple", "upgrade", "zh", "collocation", "collocationZh"];

export const countSprintWords = (value) => value.match(/\b\w+(?:[’'-]\w+)*/gu)?.length ?? 0;

function isTable(table) {
  return text(table?.title) && Array.isArray(table.columns) && table.columns.length > 1 &&
    table.columns.every(text) && Array.isArray(table.rows) && table.rows.length > 0 && table.rows.every((row) =>
      Array.isArray(row) && row.length === table.columns.length &&
      row.every((value) => text(value) || Number.isFinite(value)));
}

function validReference(reference) {
  if (!text(reference?.title) || !text(reference.note) || !text(reference.url)) return false;
  try {
    return new URL(reference.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function validateFinalSprint(data) {
  if (data?.format !== FINAL_SPRINT_FORMAT || data.schemaVersion !== 1 ||
      !types.every((type) => text(data.legend?.[type]))) throw new Error("预测阅读台教材版本不匹配");
  for (const part of ["A", "B"]) {
    const group = data["part" + part];
    const predicted = part === "A" ? 12 : 14;
    const priorityCount = part === "A" ? 6 : 8;
    if (!Array.isArray(group?.cases) || group.cases.length !== predicted + 17 ||
        !Array.isArray(group.predictionIds) || group.predictionIds.length !== predicted ||
        !Array.isArray(group.pastIds) || group.pastIds.length !== 17 ||
        !Array.isArray(group.coreIds) || group.coreIds.length !== (part === "A" ? 6 : 2)) {
      throw new Error(part + " 部分题目数量不正确");
    }
    const cases = new Map(group.cases.map((item) => [item.id, item]));
    const partition = new Set([...group.predictionIds, ...group.pastIds]);
    if (cases.size !== group.cases.length || partition.size !== cases.size ||
        [...partition].some((id) => !cases.has(id)) || new Set(group.coreIds).size !== group.coreIds.length ||
        group.coreIds.some((id) => !group.predictionIds.includes(id))) throw new Error(part + " 部分题目引用不正确");
    for (const item of group.cases) {
      const isPast = group.pastIds.includes(item.id);
      const [min, max] = part === "A" ? [80, 120] : [160, 200];
      if (!/^[ab]-[a-z0-9-]+$/u.test(item.id) || !item.id.startsWith(part.toLowerCase() + "-") ||
          ![item.title, item.taskZh, item.routeZh, item.source].every(text) ||
          !Object.hasOwn(modes[part], item.mode) ||
          (part === "B" && !Object.hasOwn(forms, item.materialForm)) ||
          (part === "A" && ![item.greeting, item.signoff].every(text)) ||
          !Array.isArray(item.paragraphs) || item.paragraphs.length !== 3 ||
          !Array.isArray(item.plainParagraphs) || item.plainParagraphs.length !== 3 ||
          !item.paragraphs.every((paragraph, index) => validSegments(paragraph) && sourceText(paragraph) === item.plainParagraphs[index]) ||
          item.wordCount < min || item.wordCount > max ||
          item.wordCount !== countSprintWords(item.plainParagraphs.join(" ")) ||
          (item.paragraphsZh && !validChinese(item.paragraphsZh)) ||
          (item.translation && !validChinese(item.translation)) ||
          (item.material && (!Array.isArray(item.material) || !item.material.every(isTable))) ||
          (isPast ? item.kind !== "past-paper" : (item.kind !== "original" || item.year != null ||
            !["S", "A"].includes(item.priority) || !validChinese(item.paragraphsZh) ||
            !Array.isArray(item.quick) || item.quick.length !== 3 ||
            !item.quick.every((entry) => [entry.label, entry.en, entry.zh].every(text))))) {
        throw new Error("范文数据不完整：" + item.id);
      }
    }
    const years = group.pastIds.map((id) => cases.get(id).year).sort((a, b) => a - b);
    if (years.some((year, index) => year !== 2010 + index) ||
        group.predictionIds.filter((id) => cases.get(id).priority === "S").length !== priorityCount) {
      throw new Error(part + " 部分真题年份或预测优先级不正确");
    }
    if (part === "A") {
      const sequences = [group.primaryIds, group.specialistIds, group.variantIds];
      if (!sequences.every((entries) => Array.isArray(entries) && entries.length === 2) ||
          sequences.flat().join() !== group.coreIds.join() ||
          group.primaryIds.some((id) => !cases.get(id).translation) ||
          !group.modules?.find((item) => item.id === "s-emergency")?.rows?.every((row) =>
            [row.scene, row.en1, row.en2, row.zh1, row.zh2].every(text))) {
        throw new Error("小作文母版缺少主背译文或应急功能句");
      }
    } else {
      if (group.coreIds.some((id) => !cases.get(id).translation) ||
          !Array.isArray(group.opening) || group.opening.length !== 3 ||
          !group.opening.every((item) => [item.title, item.note].every(text) &&
            Array.isArray(item.paragraphs) && item.paragraphs.length > 0 && item.paragraphs.every(validSegments)) ||
          ![group.ending?.note, group.ending?.optional, group.ending?.optionalB].every(text)) {
        throw new Error("大作文母版缺少主背译文或首尾变式");
      }
    }
  }
  if (!Array.isArray(data.vocab) || data.vocab.length !== 24 ||
      data.vocab.filter((item) => item.priority === "S").length !== 10 ||
      !data.vocab.every((item) => ["S", "A"].includes(item.priority) && vocabFields.every((key) => text(item[key])))) {
    throw new Error("写作词汇不完整");
  }
  if (!Array.isArray(data.references) || !data.references.every(validReference)) {
    throw new Error("预测参考来源链接无效");
  }
  return data;
}

export function getFinalSprint(overlays = []) {
  const items = overlays.filter((item) => item?.format === FINAL_SPRINT_FORMAT);
  if (items.length !== 1) throw new Error("未找到唯一的预测阅读台教材");
  return validateFinalSprint(items[0]);
}

function element(tag, className = "", value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

const note = (value, style = "note") => element("p", "bcf-" + style, value);

function button(label, activate, className = "bcf-btn") {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", activate);
  return node;
}

function disclosure(label) {
  const node = element("details", "bcf-disclosure");
  node.append(element("summary", "", label));
  return node;
}

function english(body, style = "") {
  const node = element("p", ["bcf-en", style].filter(Boolean).join(" "));
  node.lang = "en";
  if (typeof body === "string") node.textContent = body;
  else node.append(...body.map(({ type, text }) => element("span", "bcf-" + type, text)));
  return node;
}

function choose(label, choices) {
  const select = element("select", "bcf-select");
  select.setAttribute("aria-label", label);
  select.append(...choices.map(([value, name]) => new Option(name, value)));
  return select;
}

function tabs(choices, label, activate) {
  const node = element("div", "bcf-tabs");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", label);
  for (const [value, title] of Object.entries(choices)) {
    const item = button(title, () => activate(value), "bcf-tab");
    item.dataset.value = value;
    node.append(item);
  }
  return node;
}

function setTab(tabs, value) {
  for (const item of tabs.children) item.setAttribute("aria-pressed", String(item.dataset.value === value));
}

function legend(data) {
  const node = element("div", "bcf-legend");
  const labels = { fixed: "固定句架", task: "贴题必改", prepared: "可复用成品" };
  for (const type of types) {
    const item = element("span", "bcf-" + type, labels[type]);
    item.title = data.legend[type];
    node.append(item);
  }
  return node;
}

function caseTitle(item) {
  return item.year ? item.year + " · " + item.title : item.title;
}

function labelFor(item, part) {
  const label = item.mode + " · " + modes[part][item.mode];
  return part === "B" ? label + " / " + forms[item.materialForm] : label;
}

function levelFor(group, part, id) {
  if (part === "B" || group.primaryIds.includes(id)) return "全文主背";
  return group.specialistIds.includes(id) ? "主体优先" : "短变式";
}

function renderMaterial(item) {
  const details = disclosure("模拟题面");
  details.open = true;
  details.append(note(item.taskZh));
  if (item.material?.length) {
    if (!item.taskZh.includes("自拟")) details.append(note("图表数据为自拟练习数据。", "meta"));
    const tables = element("div", "bcf-material");
    for (const data of item.material) {
      const wrap = element("div", "bcf-tablewrap");
      wrap.tabIndex = 0;
      wrap.setAttribute("role", "region");
      wrap.setAttribute("aria-label", data.title);
      const table = element("table", "bcf-table");
      table.createCaption().textContent = data.title;
      const heading = table.createTHead().insertRow();
      for (const name of data.columns) {
        const th = element("th", "", name);
        th.scope = "col";
        heading.append(th);
      }
      const rows = table.createTBody();
      for (const dataRow of data.rows) {
        const row = rows.insertRow();
        for (const value of dataRow) row.insertCell().textContent = value;
      }
      wrap.append(table);
      tables.append(wrap);
    }
    details.append(tables);
  }
  return details;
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
    if (!document.execCommand("copy")) throw new Error("Copy unavailable");
  } finally {
    input.remove();
    focused?.focus({ preventScroll: true });
  }
}

function renderFull(panel, item, state) {
  panel.append(legend(state.data));
  const paper = element("div", "bcf-paper");
  if (item.greeting) paper.append(english(item.greeting, "bcf-greeting"));
  const paragraphs = state.part === "B" ? ["描述材料", "展开论证", "回应与建议"] : ["写作目的", "核心任务", "收束"];
  item.paragraphs.forEach((paragraph, index) => {
    const row = element("section", "bcf-paragraph");
    row.append(note(paragraphs[index], "par-label"), english(paragraph));
    paper.append(row);
  });
  if (item.signoff) paper.append(english(item.signoff, "bcf-signoff"));
  const actions = element("div", "bcf-actions");
  const copy = button("复制全文", async () => {
    const value = [item.greeting, ...item.plainParagraphs, item.signoff].filter(Boolean).join("\n\n");
    try {
      await copyText(value);
      copy.textContent = "已复制";
    } catch {
      copy.textContent = "请长按正文复制";
    }
  });
  const hide = button("遮住英文", () => {
    const hidden = paper.classList.toggle("bcf-hidden-en");
    paper.setAttribute("aria-hidden", String(hidden));
    hide.setAttribute("aria-pressed", String(hidden));
    hide.textContent = hidden ? "显示英文" : "遮住英文";
  });
  hide.setAttribute("aria-pressed", "false");
  actions.append(copy, hide);
  panel.append(paper, actions);
  const chinese = item.translation ?? item.paragraphsZh;
  if (chinese) {
    const details = disclosure(item.translation ? "中文译文" : "中文段意");
    details.append(...chinese.map((line) => note(line, "zh")));
    panel.append(details);
  }
}

function renderFill(panel, item) {
  for (const entry of item.quick ?? []) {
    const section = element("section", "bcf-quick");
    section.append(element("h4", "", entry.label), english(entry.en, "bcf-prepared"), note(entry.zh, "zh"));
    panel.append(section);
  }
  const all = disclosure("查看正文中的全部替换内容");
  item.paragraphs.forEach((paragraph, index) => {
    const section = element("section", "bcf-quick");
    section.append(element("h4", "", "第 " + (index + 1) + " 段"));
    for (const segment of paragraph) {
      if (segment.type !== "fixed") section.append(english(segment.text, "bcf-" + segment.type));
    }
    all.append(section);
  });
  panel.append(all);
}

function renderChinese(panel, item, state) {
  panel.append(note(item.routeZh, "route"));
  const labels = state.part === "B" ? ["描述材料", "核心论证", "行动建议"] : ["目的", "核心任务", "收束"];
  item.paragraphsZh?.forEach((line, index) => {
    const section = element("section", "bcf-quick");
    section.append(element("h4", "", labels[index]), note(line, "zh"));
    panel.append(section);
  });
}

function readEssay(state, item) {
  const reader = state.reader;
  reader.dataset.finalSprintCase = item.id;
  const heading = element("header", "bcf-reader-head");
  const meta = [item.kind === "past-paper" ? item.year + " 真题" : "2027 · 原创模拟",
    labelFor(item, state.part), item.wordCount + " 词"];
  if (state.chapter === "core") meta.push(levelFor(state.group, state.part, item.id));
  heading.append(element("h3", "", item.title), note(meta.join(" · "), "meta"));
  const panel = element("div", "bcf-view");
  const modeTabs = tabs(views, "阅读视图", (mode) => {
    state.mode = mode;
    drawMode();
  });
  function drawMode() {
    setTab(modeTabs, state.mode);
    panel.replaceChildren();
    if (state.mode === "full") renderFull(panel, item, state);
    else if (state.mode === "fill") renderFill(panel, item);
    else renderChinese(panel, item, state);
  }
  reader.append(heading, modeTabs);
  drawMode();
  if (item.kind === "past-paper") {
    const original = state.options.originalPaper?.(item);
    if (original) reader.append(original);
  } else reader.append(renderMaterial(item));
  reader.append(panel);
  if (item.kind === "past-paper") {
    const review = state.options.reviewControl?.(item);
    if (review) reader.append(review);
  }
  reader.append(essayPager(state, item));
  if (state.chapter !== "core") heading.after(essayPager(state, item));
}

function essayPager(state, item) {
  const at = state.visible.indexOf(item);
  const node = element("div", "bcf-pagination");
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", "范文切换");
  const previous = button("上一篇", () => selectCase(state, state.visible[at - 1].id, true));
  const next = button("下一篇", () => selectCase(state, state.visible[at + 1].id, true));
  previous.dataset.finalSprintPage = "previous";
  next.dataset.finalSprintPage = "next";
  previous.disabled = at <= 0;
  next.disabled = at >= state.visible.length - 1;
  node.append(previous, note((at + 1) + " / " + state.visible.length, "position"), next);
  return node;
}

function renderExtra(state) {
  const reader = state.reader;
  if (state.part === "A") {
    reader.append(element("h3", "", "低频应急功能句"));
    const module = state.group.modules.find(({ id }) => id === "s-emergency");
    for (const row of module.rows) {
      const section = element("section", "bcf-quick");
      section.append(element("h4", "", row.scene), english(row.en1), note(row.zh1, "zh"),
        english(row.en2), note(row.zh2, "zh"));
      reader.append(section);
    }
  } else {
    reader.append(element("h3", "", "首段变式与可选句"), legend(state.data));
    for (const item of state.group.opening) {
      const section = element("section", "bcf-quick");
      section.append(element("h4", "", item.title), note(item.note),
        ...item.paragraphs.map((paragraph) => english(paragraph)));
      reader.append(section);
    }
    const section = element("section", "bcf-quick");
    const ending = state.group.ending;
    section.append(element("h4", "", "结尾可选句"), note(ending.note), english(ending.optional), english(ending.optionalB));
    reader.append(section);
  }
}

function selectCase(state, id, navigate = false) {
  state.selected = id;
  for (const option of state.list.querySelectorAll("button[data-case]")) {
    if (option.dataset.case === id) option.setAttribute("aria-current", "true");
    else option.removeAttribute("aria-current");
  }
  state.mobile.value = id ?? "";
  state.reader.replaceChildren();
  delete state.reader.dataset.finalSprintCase;
  const item = state.byId.get(id);
  if (item) readEssay(state, item);
  else if (id === "extra") renderExtra(state);
  else state.reader.append(note("没有匹配的题目。"));
  if (navigate) state.options.onLibraryNavigate?.(state.reader);
}

function filterCases(state, preferred) {
  const { list, mobile, input, modeFilter, priority, material, count } = state;
  const query = input.value.trim().toLowerCase();
  const year = state.chapter === "past" && /^\d{4}$/u.test(query) ? Number(query) : null;
  state.visible = state.cases.filter((item) =>
    (!modeFilter?.value || item.mode === modeFilter.value) &&
    (!priority?.value || item.priority === priority.value) &&
    (!material?.value || item.materialForm === material.value) &&
    (year === null ? state.search.get(item.id).includes(query) : item.year === year));
  list.replaceChildren();
  mobile.replaceChildren();
  count.textContent = state.visible.length + " 篇";
  let lastPriority = "";
  for (const item of state.visible) {
    if (state.chapter === "prediction" && item.priority !== lastPriority) {
      list.append(note(item.priority === "S" ? "S · 优先" : "A · 补充", "list-label"));
      lastPriority = item.priority;
    }
    const option = button("", () => selectCase(state, item.id, true), "bcf-case");
    option.dataset.case = item.id;
    const suffix = state.chapter === "core" ? " · " + levelFor(state.group, state.part, item.id) : "";
    const title = caseTitle(item);
    option.append(element("strong", "", title), element("small", "", labelFor(item, state.part) + suffix));
    list.append(option);
    mobile.append(new Option(title, item.id));
  }
  if (state.chapter === "core") {
    const label = state.part === "A" ? "低频应急功能句" : "首段变式与可选句";
    const option = button(label, () => selectCase(state, "extra", true), "bcf-case bcf-extra-case");
    option.dataset.case = "extra";
    list.append(option);
    mobile.append(new Option(label, "extra"));
  }
  mobile.disabled = mobile.options.length === 0;
  const id = [preferred, state.selected].find((candidate) => candidate === "extra" ||
    state.visible.some((item) => item.id === candidate));
  selectCase(state, id ?? state.visible[0]?.id);
}

function filterRail(state) {
  const rail = element("aside", "bcf-rail");
  rail.setAttribute("aria-label", "题目目录");
  const toolbar = element("div", "bcf-toolbar");
  state.input = element("input", "bcf-input");
  state.input.type = "search";
  state.input.placeholder = "搜索题目、年份或英文";
  state.input.setAttribute("aria-label", "搜索本章题目");
  if (state.chapter !== "core") {
    state.modeFilter = choose("主体模板或功能", [["", state.part === "A" ? "全部功能" : "全部主体"],
      ...Object.entries(modes[state.part]).map(([value, label]) => [value, value + " · " + label])]);
    toolbar.append(state.input, state.modeFilter);
    if (state.part === "B") {
      const available = new Set(state.cases.map(({ materialForm }) => materialForm));
      state.material = choose("材料形式", [["", "全部材料"], ...Object.entries(forms).filter(([value]) => available.has(value))]);
      toolbar.append(state.material);
    }
    if (state.chapter === "prediction") {
      state.priority = choose("优先级", [["", "全部优先级"], ["S", "S · 优先"], ["A", "A · 补充"]]);
      toolbar.append(state.priority);
    }
    rail.append(toolbar);
  }
  state.count = note("", "count");
  state.mobile = choose("选择范文", []);
  state.mobile.classList.add("bcf-mobile-select");
  state.list = element("div", "bcf-list");
  state.mobile.addEventListener("change", () => selectCase(state, state.mobile.value, true));
  state.input.addEventListener("input", () => filterCases(state));
  for (const filter of [state.modeFilter, state.material, state.priority]) {
    filter?.addEventListener("change", () => filterCases(state));
  }
  if (state.chapter !== "core") rail.append(state.count);
  rail.append(state.mobile, state.list);
  return rail;
}

function mountWorkspace(host, data, part, chapter, options) {
  const group = data["part" + part];
  const byId = new Map(group.cases.map((item) => [item.id, item]));
  const ids = group[chapter + "Ids"];
  const cases = (chapter === "past" ? [...ids].reverse() : ids).map((id) => byId.get(id));
  const search = new Map(cases.map((item) => [item.id, essaySearchText(item)]));
  const shell = element("div", "bcf-workspace");
  const reader = element("article", "bcf-reader");
  const state = { data, part, chapter, options, group, byId, cases, search, reader, mode: "full" };
  shell.append(filterRail(state), reader);
  host.append(shell);
  if (chapter === "prediction" && data.references.length) {
    const sources = disclosure("预测参考来源");
    sources.classList.add("bcf-sources");
    for (const reference of data.references) {
      const link = element("a", "", reference.title);
      link.href = reference.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      const row = element("p");
      row.append(link, document.createTextNode(" · " + reference.note));
      sources.append(row);
    }
    host.append(sources);
  }
  filterCases(state);
  return {
    reveal(id) {
      if (!state.cases.some((item) => item.id === id)) return null;
      if (!state.visible.some((item) => item.id === id)) {
        for (const field of [state.input, state.modeFilter, state.material, state.priority]) {
          if (field) field.value = "";
        }
      }
      filterCases(state, id);
      return reader;
    },
  };
}

function mountVocab(host, data) {
  let level = "S";
  let page = 0;
  const size = 6;
  const search = element("input", "bcf-input");
  search.type = "search";
  search.placeholder = "搜索中文、英文或搭配";
  search.setAttribute("aria-label", "搜索写作词汇");
  const choices = tabs({ S: "S · 核心", A: "A · 参考" }, "词汇优先级", (value) => {
    level = value;
    page = 0;
    draw();
  });
  search.addEventListener("input", () => {
    page = 0;
    draw();
  });
  const filters = element("div", "bcf-toolbar bcf-vocab-toolbar");
  filters.append(choices, search);
  const grid = element("div", "bcf-vocab-grid");
  const pager = element("div", "bcf-pagination");
  const position = note("", "position");
  const previous = button("上一页", () => {
    page -= 1;
    draw();
  });
  const next = button("下一页", () => {
    page += 1;
    draw();
  });
  pager.append(previous, position, next);
  host.append(filters, grid, pager);
  const vocab = data.vocab.map((item, index) => ({ ...item, id: "vocab-" + index, terms: vocabSearchText(item) }));

  function draw() {
    setTab(choices, level);
    const query = search.value.trim().toLowerCase();
    const rows = vocab.filter((item) => item.priority === level && item.terms.includes(query));
    const pages = Math.max(1, Math.ceil(rows.length / size));
    grid.replaceChildren();
    for (const item of rows.slice(page * size, (page + 1) * size)) {
      const card = element("section", "bcf-vocab-card");
      card.dataset.finalSprintVocab = item.id;
      card.append(english(item.simple, "bcf-vocab-simple"), english(item.upgrade, "bcf-vocab-upgrade"),
        note(item.zh, "zh"), english(item.collocation), note(item.collocationZh, "zh"));
      grid.append(card);
    }
    if (!rows.length) grid.append(note("没有匹配的词汇。"));
    previous.disabled = page === 0;
    next.disabled = page + 1 >= pages;
    position.textContent = (page + 1) + " / " + pages + " 页 · " + rows.length + " 组";
  }
  draw();
  return {
    reveal(id) {
      const item = vocab.find((candidate) => candidate.id === id);
      if (!item) return null;
      level = item.priority;
      search.value = "";
      page = Math.floor(vocab.filter((candidate) => candidate.priority === level).indexOf(item) / size);
      draw();
      return grid.querySelector('[data-final-sprint-vocab="' + CSS.escape(id) + '"]');
    },
  };
}

function essaySearchText(item) {
  return [item.title, item.year, item.taskZh, item.routeZh, ...item.plainParagraphs].join(" ").toLowerCase();
}
const vocabSearchText = (item) => vocabFields.map((key) => item[key]).join(" ").toLowerCase();
const chapterStates = new WeakMap();

export function finalSprintAnchor(data, part, id) {
  if (id?.startsWith("vocab-")) return "writing-vocab";
  const group = data["part" + part];
  const section = group.coreIds.includes(id) ? "templates" : group.predictionIds.includes(id) ? "predictions" : "prompts";
  return part.toLowerCase() + "-" + section;
}

export function mountFinalSprint(host, data, { part, ...options }) {
  const prefix = part.toLowerCase();
  const definitions = [
    ["core", prefix + "-templates", "核心母版"],
    ["prediction", prefix + "-predictions", "模拟押题"],
    ["past", prefix + "-prompts", "历年真题"],
    ...(part === "B" ? [["vocab", "writing-vocab", "词汇升级"]] : []),
  ];
  host.classList.add("bcf-root");
  host.replaceChildren();
  const chapters = new Map();
  for (const [chapter, id, title] of definitions) {
    const section = element("section", "learning-section bcf-chapter");
    section.id = id;
    section.hidden = true;
    section.append(element("h2", "bcf-chapter-title", title));
    host.append(section);
    const state = chapter === "vocab" ? mountVocab(section, data) : mountWorkspace(section, data, part, chapter, options);
    chapters.set(id, state);
  }
  chapterStates.set(host, { data, part, chapters });
  return [...host.children];
}

export function finalSprintSearchItems(data) {
  const essays = ["A", "B"].flatMap((part) => data["part" + part].cases.map((item) => ({
    part, anchor: finalSprintAnchor(data, part, item.id), lessonId: item.id,
    title: caseTitle(item), summary: item.taskZh,
    type: item.kind === "past-paper" ? "真题范文" : "原创预测", searchText: essaySearchText(item),
  })));
  return essays.concat(data.vocab.map((item, index) => ({
    part: "B", anchor: "writing-vocab", lessonId: "vocab-" + index,
    title: item.upgrade, summary: item.zh, type: "写作词汇", searchText: vocabSearchText(item),
  })));
}

export function revealFinalSprintCase(host, id) {
  const state = chapterStates.get(host);
  return state?.chapters.get(finalSprintAnchor(state.data, state.part, id))?.reveal(id) ?? null;
}
