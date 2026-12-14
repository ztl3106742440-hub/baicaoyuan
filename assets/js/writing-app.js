import {
  exportStudyBackup,
  getReviewState,
  importStudyBackup,
  previewStudyBackup,
  readPreference,
  savePreference,
  saveReviewState,
} from "./storage.js";
import { loadWritingData } from "./writing-data.js";
import { createExamDirections, examPaperUrl } from "./writing-exam-directions.js";
import { finalSprintAnchor, finalSprintSearchItems, getFinalSprint, mountFinalSprint, revealFinalSprintCase } from "./writing-final-sprint.js";
import { configurePageZoom, isCompactPage, watchCompactPage } from "./page-zoom.js";

const part = document.body.dataset.part;
const qaMode = new URLSearchParams(location.search).get("qa") === "1";
const shell = document.querySelector("#appShell");
const shade = document.querySelector("#drawerShade");
const sidebar = document.querySelector("#sidebar");
const contentStatus = document.querySelector("#contentStatus");
const actionStatus = document.querySelector("#writingActionStatus");
const lessonHost = document.querySelector("#writingLessons");
const appBar = document.querySelector(".app-bar");
const themeKey = "kaoyan.writing.theme";
const partLabels = { A: "小作文", B: "大作文" };
const reviewOptions = [
  ["new", "未学"],
  ["fuzzy", "模糊"],
  ["mastered", "掌握"],
];

let actionStatusTimer = null;

function announceAction(message, tone = "error") {
  if (!actionStatus) return;
  clearTimeout(actionStatusTimer);
  actionStatus.textContent = message;
  actionStatus.dataset.tone = tone;
  actionStatusTimer = setTimeout(() => {
    actionStatus.textContent = "";
    delete actionStatus.dataset.tone;
  }, 6000);
}
const themeInformation = {
  nature: {
    src: new URL("../illustrations/nature-reader.svg", import.meta.url).href,
    alt: "林间阅读的猫狗插画",
    caption: "FOREST READER · 主题 A",
    color: "#eef0df",
  },
  newspaper: {
    src: new URL("../illustrations/newspaper-chart.svg", import.meta.url).href,
    alt: "报纸铜版画风格数据图",
    caption: "THE WRITING REVIEW · 主题 B",
    color: "#282924",
  },
  collage: {
    src: new URL("../illustrations/editorial-collage.svg", import.meta.url).href,
    alt: "花卉与纸片的编辑拼贴",
    caption: "FLEURS & NOTES · 主题 C",
    color: "#f7e4dc",
  },
};
function element(tag, className = "", text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = text;
  return node;
}

function createReviewControl(entry) {
  const control = element("div", "review-control");
  control.append(element("span", "", "掌握状态"));
  let currentStatus = "new";
  const renderStatus = () => {
    for (const button of buttons) {
      const active = button.dataset.reviewStatus === currentStatus;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    }
  };
  const buttons = reviewOptions.map(([value, label]) => {
    const button = element("button", "", label);
    button.type = "button";
    button.dataset.reviewStatus = value;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", async () => {
      for (const candidate of buttons) candidate.disabled = true;
      try {
        const saved = await saveReviewState(entry.id, value, activeBundle?.writingContentVersion ?? null);
        if (saved == null) throw new Error("当前浏览器没有开放本地存储");
        currentStatus = value;
        renderStatus();
      } catch (error) {
        renderStatus();
        announceAction(`掌握状态没有保存：${error.message}`);
      } finally {
        for (const candidate of buttons) candidate.disabled = false;
      }
    });
    control.append(button);
    return button;
  });
  getReviewState(entry.id).then((state) => {
    currentStatus = state?.status ?? "new";
    renderStatus();
  }).catch((error) => announceAction(`本机掌握状态暂时无法读取：${error.message}`));
  return control;
}

let activeBundle = null;
let finalSprint = null;
let entryIndex = new Map();
let currentPartSections = [];
let activeChapterId = null;
let chapterBrowser = null;
const paperEntries = new Map();

function applyTheme(theme, persist = true) {
  const selected = themeInformation[theme] ? theme : "nature";
  document.documentElement.dataset.theme = selected;
  const info = themeInformation[selected];
  const image = document.querySelector("#heroArt");
  const caption = document.querySelector("#heroCaption");
  if (image) {
    image.src = info.src;
    image.alt = info.alt;
  }
  if (caption) caption.textContent = info.caption;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", info.color);
  for (const button of document.querySelectorAll("[data-theme-choice]")) {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === selected));
  }
  if (persist) {
    try { localStorage.setItem(themeKey, selected); } catch {}
    void savePreference("writingTheme", selected).catch(() => {});
  }
}

function configureTheme() {
  const requestedTheme = new URLSearchParams(location.search).get("theme");
  applyTheme(themeInformation[requestedTheme] ? requestedTheme : document.documentElement.dataset.theme, false);
  for (const button of document.querySelectorAll("[data-theme-choice]")) {
    button.addEventListener("click", () => applyTheme(button.dataset.themeChoice));
  }
  readPreference("writingTheme").then((record) => {
    let hasLocal = false;
    try { hasLocal = Boolean(localStorage.getItem(themeKey)); } catch {}
    if (!hasLocal && record?.value) applyTheme(record.value);
  }).catch(() => {});
  addEventListener("storage", (event) => {
    if (event.key === themeKey && event.newValue) applyTheme(event.newValue, false);
  });
}

function isNarrow() {
  return isCompactPage();
}

let drawerReturnFocus = null;

function drawerFocusableElements() {
  return [...sidebar.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((node) => !node.hidden && node.getClientRects().length > 0);
}

function setDrawer(open, { restoreFocus = true } = {}) {
  const wasOpen = shell.classList.contains("drawer-open");
  const shouldOpen = Boolean(open && isNarrow());
  if (shouldOpen && !wasOpen) drawerReturnFocus = document.activeElement;
  shell.classList.toggle("drawer-open", shouldOpen);
  shade.hidden = !shouldOpen;
  document.body.style.overflow = shouldOpen ? "hidden" : "";
  document.querySelector("#openDrawer")?.setAttribute("aria-expanded", String(shouldOpen));
  sidebar.inert = isNarrow() && !shouldOpen;
  if (isNarrow() && !shouldOpen) sidebar.setAttribute("aria-hidden", "true");
  else sidebar.removeAttribute("aria-hidden");
  if (shouldOpen) {
    requestAnimationFrame(() => document.querySelector("#sidebarCollapse")?.focus());
  } else if (wasOpen && restoreFocus && drawerReturnFocus instanceof HTMLElement) {
    drawerReturnFocus.focus({ preventScroll: true });
  }
}

function configureSidebar() {
  let collapsed = false;
  try { collapsed = localStorage.getItem("kaoyan.writing.sidebarCollapsed") === "true"; } catch {}
  shell.classList.toggle("sidebar-collapsed", collapsed && !isNarrow());
  const collapseButton = document.querySelector("#sidebarCollapse");
  const label = collapseButton.querySelector(".collapse-label");
  function refreshLabel() {
    const isCollapsed = shell.classList.contains("sidebar-collapsed");
    collapseButton.setAttribute("aria-expanded", String(!isCollapsed));
    label.textContent = isNarrow() ? "关闭目录" : isCollapsed ? "展开目录" : "收起目录";
  }
  refreshLabel();
  setDrawer(false, { restoreFocus: false });
  collapseButton.addEventListener("click", () => {
    if (isNarrow()) {
      setDrawer(false);
      return;
    }
    const next = !shell.classList.contains("sidebar-collapsed");
    shell.classList.toggle("sidebar-collapsed", next);
    try { localStorage.setItem("kaoyan.writing.sidebarCollapsed", String(next)); } catch {}
    refreshLabel();
  });
  document.querySelector("#openDrawer").addEventListener("click", () => setDrawer(true));
  shade.addEventListener("click", () => setDrawer(false));
  watchCompactPage(() => {
    setDrawer(false, { restoreFocus: false });
    refreshLabel();
  });
  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && shell.classList.contains("drawer-open")) {
      event.preventDefault();
      setDrawer(false);
      return;
    }
    if (event.key !== "Tab" || !shell.classList.contains("drawer-open")) return;
    const focusable = drawerFocusableElements();
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

function configureLearningUtilities() {
  for (const [id, open] of [["expandAllContent", true], ["collapseAllContent", false]]) {
    document.getElementById(id).addEventListener("click", () => {
      for (const details of lessonHost.querySelectorAll(".active-chapter details")) details.open = open;
      if (isNarrow()) setDrawer(false);
    });
  }
  for (const link of document.querySelectorAll(".top-page-button[data-part-link]")) {
    if (link.getAttribute("aria-current") === "page") {
      link.addEventListener("click", (event) => event.preventDefault());
      link.addEventListener("dblclick", (event) => {
        event.preventDefault();
        scrollTo({ top: 0, behavior: "instant" });
      });
    }
  }
}

function setActiveSection(id) {
  for (const link of document.querySelectorAll("#sectionNav a")) {
    const active = link.hash === `#${id}`;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

function chapterTitle(id) {
  return document.querySelector(`#sectionNav a[href="#${CSS.escape(id)}"] span`)?.textContent?.trim()
    ?? document.querySelector(`#${CSS.escape(id)} h2`)?.textContent?.trim()
    ?? id;
}

function updateChapterBrowser() {
  if (!chapterBrowser || !activeChapterId) return;
  const index = currentPartSections.findIndex((section) => section.id === activeChapterId);
  chapterBrowser.querySelector("[data-chapter-status]").textContent = `第 ${index + 1} / ${currentPartSections.length} 章 · ${chapterTitle(activeChapterId)}`;
  chapterBrowser.querySelector("[data-chapter-previous]").disabled = index <= 0;
  chapterBrowser.querySelector("[data-chapter-next]").disabled = index >= currentPartSections.length - 1;
}

function scrollToReadingStart(target) {
  const headerHeight = appBar.getBoundingClientRect().height + chapterBrowser.getBoundingClientRect().height;
  const top = target.getBoundingClientRect().top + scrollY - headerHeight - 12;
  scrollTo({ top: Math.max(0, top), behavior: "instant" });
}

function focusHeading(heading) {
  heading?.setAttribute("tabindex", "-1");
  heading?.focus({ preventScroll: true });
}

function resolveLesson(id) {
  if (!id) return null;
  const items = finalSprint[`part${part}`].cases;
  if (items.some((item) => item.id === id) || (part === "B" && /^vocab-\d+$/u.test(id))) return id;
  const shortYear = id.match(/^v8a-case-a(\d{2})$/u)?.[1];
  const year = shortYear ? "20" + shortYear : id.match(/^v8-b-(?:paper|apply-.+)-(\d{4})$/u)?.[1];
  const candidate = `${part.toLowerCase()}-${year}`;
  return items.some((item) => item.id === candidate) ? candidate : null;
}

function chapterFor(id) {
  if (currentPartSections.some((section) => section.id === id)) return id;
  if (/(?:topics|expressions)$/u.test(id)) return `${part.toLowerCase()}-predictions`;
  if (/prompts$/u.test(id)) return `${part.toLowerCase()}-prompts`;
  return currentPartSections[0]?.id;
}

function showChapter(id, { updateHistory = false, focus = false, scroll = true, lessonId: requested = null } = {}) {
  const lessonId = resolveLesson(requested);
  const chapterId = lessonId ? finalSprintAnchor(finalSprint, part, lessonId) : chapterFor(id);
  const target = currentPartSections.find((section) => section.id === chapterId);
  if (!target) return;
  activeChapterId = chapterId;
  for (const section of currentPartSections) {
    const active = section === target;
    section.hidden = !active;
    section.classList.toggle("active-chapter", active);
  }
  setActiveSection(chapterId);
  updateChapterBrowser();
  const lessonTarget = lessonId ? revealFinalSprintCase(lessonHost, lessonId) : null;
  if (updateHistory) {
    const url = new URL(location.href);
    url.searchParams.delete("entry");
    if (lessonId) url.searchParams.set("lesson", lessonId);
    else url.searchParams.delete("lesson");
    url.hash = chapterId;
    if (url.href !== location.href) history.pushState({}, "", url);
  }
  if (focus) focusHeading(lessonTarget?.querySelector("h3") ?? lessonTarget ?? target.querySelector("h2"));
  if (scroll) scrollToReadingStart(lessonTarget ?? target);
}

function showLocation({ initial = false } = {}) {
  const query = new URLSearchParams(location.search);
  const anchor = location.hash.slice(1);
  const entryId = query.get("entry") ?? (anchor.startsWith("entry-") ? anchor.slice(6) : null);
  if (entryId && entryIndex.has(entryId)) {
    const entry = entryIndex.get(entryId);
    if (entry.examPart !== part && (entry.examPart === "A" || entry.examPart === "B")) {
      location.replace(`../part-${entry.examPart.toLowerCase()}/?entry=${encodeURIComponent(entryId)}`);
      return;
    }
    const section = { prompt: "prompts", topic: "predictions", expression: "predictions", template: "templates" }[entry.kind];
    const revisedId = entry.kind === "prompt" && entry.year ? `${part.toLowerCase()}-${entry.year}` : null;
    showChapter(`${part.toLowerCase()}-${section}`, { lessonId: revisedId });
    return;
  }
  const lessonId = query.get("lesson") ?? (anchor.startsWith("bcf-case-") ? anchor.slice(9) : null);
  showChapter(anchor, { lessonId, scroll: !initial || Boolean(anchor || lessonId) });
}

function configureChapterNavigation() {
  chapterBrowser = element("nav", "chapter-browser");
  chapterBrowser.setAttribute("aria-label", `${partLabels[part]}章节浏览`);
  const previous = element("button", "chapter-arrow", "上一章");
  previous.type = "button";
  previous.dataset.chapterPrevious = "";
  const next = element("button", "chapter-arrow", "下一章");
  next.type = "button";
  next.dataset.chapterNext = "";
  const status = element("p", "chapter-status");
  status.dataset.chapterStatus = "";
  status.setAttribute("aria-live", "polite");
  previous.addEventListener("click", () => {
    const index = currentPartSections.findIndex((section) => section.id === activeChapterId);
    if (index > 0) showChapter(currentPartSections[index - 1].id, { updateHistory: true, focus: true });
  });
  next.addEventListener("click", () => {
    const index = currentPartSections.findIndex((section) => section.id === activeChapterId);
    if (index < currentPartSections.length - 1) showChapter(currentPartSections[index + 1].id, { updateHistory: true, focus: true });
  });
  chapterBrowser.append(previous, status, next);
  contentStatus.insertAdjacentElement("afterend", chapterBrowser);
  const column = appBar.closest(".main-column");
  const trackChapterHeight = () => column.style.setProperty("--chapter-browser-offset", chapterBrowser.offsetHeight + "px");
  trackChapterHeight();
  new ResizeObserver(trackChapterHeight).observe(chapterBrowser);

  for (const link of document.querySelectorAll('#sectionNav a[href^="#"]')) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      setDrawer(false, { restoreFocus: false });
      showChapter(link.hash.slice(1), { updateHistory: true, focus: true });
    });
  }
  addEventListener("popstate", () => showLocation());
}

function trackAppBarHeight() {
  const column = appBar.closest(".main-column");
  const update = () => column.style.setProperty("--app-bar-offset", `${appBar.offsetHeight}px`);
  update();
  new ResizeObserver(update).observe(appBar);
  addEventListener("pagezoomchange", update);
}

function routeFor(item) {
  const query = item.lessonId ? `?lesson=${encodeURIComponent(item.lessonId)}` : "";
  return `${item.part === part ? "" : "../part-" + item.part.toLowerCase() + "/"}${query}#${item.anchor}`;
}

function originalPaper(item) {
  if (!item.year) return null;
  const material = createExamDirections(item.year, part);
  const entry = paperEntries.get(item.year);
  const url = examPaperUrl(item.year);
  if (!material && !url && !entry?.materialSummaryZh) return null;
  const details = element("details", "study-details bcf-detail bcf-original");
  details.append(element("summary", "", "原题要求与材料"));
  if (material) details.append(material);
  else {
    const panel = element("div", "exam-directions");
    if (entry?.materialSummaryZh && entry.materialSummaryZh !== item.taskZh) {
      panel.append(element("p", "", entry.materialSummaryZh));
    }
    if (url) {
      const link = element("a", "exam-paper-link", "查看原题及材料（新标签页）");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      panel.append(link);
    }
    details.append(panel);
  }
  const facts = (entry?.verifiedFacts ?? []).filter(({ value }) => typeof value === "number");
  if (facts.length) {
    const scroll = element("div", "matrix-wrap");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", "题面数据");
    const table = element("table");
    table.createCaption().textContent = "已收录的题面数据";
    const body = table.createTBody();
    for (const fact of facts) {
      const row = body.insertRow();
      const label = element("th", "", fact.statementZh);
      label.scope = "row";
      row.append(label, element("td", "", `${fact.value}${fact.unit === "%" ? "%" : " " + (fact.unit ?? "")}`));
    }
    scroll.append(table);
    details.append(scroll);
  }
  return details;
}

function configureSearch(index) {
  const dialog = document.querySelector("#searchDialog");
  const input = document.querySelector("#searchInput");
  const output = document.querySelector("#searchResults");
  function renderResults() {
    const query = input.value.trim().toLocaleLowerCase("zh-CN");
    const matches = index.filter((item) => !query || item.searchText.includes(query)).slice(0, 30);
    if (matches.length === 0) {
      output.replaceChildren(element("p", "search-empty", "没有匹配项。试试更短的关键词。"));
      return;
    }
    output.replaceChildren(...matches.map((item) => {
      const link = element("a", "search-result");
      link.href = routeFor(item);
      link.append(
        element("span", "", `PART ${item.part} · ${partLabels[item.part]} · ${item.type}`),
        element("strong", "", item.title),
        element("small", "", item.summary),
      );
      link.addEventListener("click", (event) => {
        dialog.close();
        if (item.part !== part) return;
        event.preventDefault();
        setDrawer(false, { restoreFocus: false });
        showChapter(item.anchor, { updateHistory: true, focus: true, lessonId: item.lessonId });
      });
      return link;
    }));
  }
  document.querySelector("#openSearch").addEventListener("click", () => {
    renderResults();
    dialog.showModal();
    requestAnimationFrame(() => input.focus());
  });
  input.addEventListener("input", renderResults);
  addEventListener("keydown", (event) => {
    if (event.key === "/" && !dialog.open && !/^(INPUT|TEXTAREA)$/u.test(document.activeElement?.tagName ?? "")) {
      event.preventDefault();
      renderResults();
      dialog.showModal();
      input.focus();
    }
  });
}

function downloadJson(fileName, value) {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function backupDate() {
  return new Date().toISOString().slice(0, 10);
}

function configureDataCenter() {
  const dialog = document.querySelector("#dataDialog");
  const status = document.querySelector("#dataStatus");
  const importInput = document.querySelector("#importStudyData");
  for (const button of document.querySelectorAll(".open-data-center")) {
    button.addEventListener("click", () => {
      setDrawer(false);
      dialog.showModal();
    });
  }
  document.querySelector("#downloadTextbook").addEventListener("click", () => {
    if (!activeBundle) return;
    downloadJson(`baicaoyuan-writing-v${activeBundle.writingContentVersion ?? "preview"}.json`, activeBundle);
    status.textContent = `已下载当前终冲刺教材。`;
  });
  document.querySelector("#exportStudyData").addEventListener("click", async () => {
    try {
      const backup = await exportStudyBackup();
      downloadJson(`baicaoyuan-study-${backupDate()}.json`, backup);
      status.textContent = "学习记录已经导出。请把文件保存在可靠的位置。";
    } catch (error) {
      status.textContent = `导出失败：${error.message}`;
    }
  });
  document.querySelector("#chooseStudyData").addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const [file] = importInput.files;
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("文件超过 5 MB，请确认没有误选教材数据包。");
      const backup = JSON.parse(await file.text());
      const preview = await previewStudyBackup(backup);
      const accepted = confirm(`将新增 ${preview.additions} 条本机没有的记录；${preview.conflicts} 条同 ID 记录会保留当前平板版本，不会覆盖。继续吗？`);
      if (!accepted) {
        status.textContent = "已取消导入，没有修改本机记录。";
        return;
      }
      const result = await importStudyBackup(backup);
      status.textContent = `已新增 ${result.additions} 条记录，保留 ${result.conflictsPreserved} 条本机冲突记录。页面将在 1 秒后刷新。`;
      setTimeout(() => location.reload(), 1000);
    } catch (error) {
      status.textContent = `导入失败：${error.message}`;
    } finally {
      importInput.value = "";
    }
  });
}

async function configureServiceWorker() {
  if (!("serviceWorker" in navigator) || location.protocol === "file:") return;
  try {
    const workerUrl = new URL("../../sw.js", import.meta.url);
    const scopeUrl = new URL("../../", import.meta.url);
    await navigator.serviceWorker.register(workerUrl, { scope: scopeUrl.pathname });
  } catch {
    // Local development and unsupported hosting should not block reading.
  }
}

async function initialize() {
  history.scrollRestoration = "manual";
  configureTheme();
  configurePageZoom(() => setDrawer(false, { restoreFocus: false }));
  trackAppBarHeight();
  configureSidebar();
  configureLearningUtilities();
  configureDataCenter();
  try {
    const { bundle } = await loadWritingData();
    finalSprint = getFinalSprint(bundle.overlays);
    activeBundle = bundle;
    entryIndex = new Map(bundle.entries.map((entry) => [entry.id, entry]));
    for (const entry of bundle.entries) {
      if (entry.kind === "prompt" && entry.examPart === part && entry.year) paperEntries.set(entry.year, entry);
    }
    currentPartSections = mountFinalSprint(lessonHost, finalSprint, {
      part,
      originalPaper,
      onLibraryNavigate: (reader) => {
        focusHeading(reader.querySelector("h3"));
        scrollToReadingStart(reader);
      },
      reviewControl: (item) => {
        const entry = paperEntries.get(item.year);
        return entry ? createReviewControl(entry) : null;
      },
    });
    contentStatus.className = "content-status is-ready";
    contentStatus.textContent = "";
    configureChapterNavigation();
    configureSearch(finalSprintSearchItems(finalSprint));
    showLocation({ initial: true });
  } catch (error) {
    contentStatus.className = "content-status is-error";
    contentStatus.textContent = `终冲刺教材暂时无法加载：${error.message}`;
    configureSearch([]);
  }
  if (!qaMode) configureServiceWorker();
}

initialize();
