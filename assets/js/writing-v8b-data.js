export const V8B_FORMAT = "baicaoyuan-writing-v8b-high-retention-application-course";

export const v8bFunctions = {
  A: "邀请与活动价值",
  B: "建议与准备步骤",
  C: "招募与职责",
  D: "逐问回复",
  "C-event": "普通通知（活动／信息）",
  "A-recommend": "推荐与价值说明",
};
const segmentTypes = new Set(["fixed", "prepared", "task"]);
const hasItems = (value, size) => Array.isArray(value) && value.length === size;
const isText = (value) => typeof value === "string" && Boolean(value.trim());
const textList = (value) => Array.isArray(value) && value.length > 0 && value.every(isText);
const slotLabels = {
  goal: "目标", step1: "第一步", focus: "关注点", step2: "第二步", outcome: "预期结果",
  purpose: "目的", programme: "活动安排", benefit: "具体收益", reason: "理由", project: "项目", role: "角色",
  tasks: "任务", requirement: "所需能力", q1: "第一问", a1: "第一答", q2: "第二问", a2: "第二答",
  offer: "可提供的帮助", experience: "经验", object: "推荐对象", feature: "特色", value: "价值", action: "行动", help: "具体帮助",
  eventGoal: "活动目的", eventContent: "活动安排", realBenefit: "参加收益", whyWorth: "价值理由", invitedRole: "受邀者职责",
  response: "回复内容", adviceStep1: "第一步建议", adviceFocus: "建议关注点", adviceStep2: "第二步建议", logistics: "现场安排",
  projectGoal: "项目目标", responsibilities: "岗位职责", requirements: "任职能力", application: "报名方式",
  expertRole: "专家职责", evaluation: "评价内容", objectFeature: "对象特点", deepValue: "实际价值",
  bookClub: "读书会用途", placeValue: "游览价值", filmValue: "电影价值", personalFit: "与对方的契合点",
  event: "通知事项", info: "具体信息", detail: "必要细节", need: "实际需求", background: "推荐铺垫",
};

export function getV8BCourse(overlays) {
  const course = overlays.find((item) => item?.format === V8B_FORMAT);
  if (course?.schemaVersion !== 1 || !["review-candidate", "V8D review"].includes(course.publicationStatus) ||
      !Array.isArray(course.cases) || !course.cases.length || !hasItems(course.coreModules, 4) ||
      !Array.isArray(course.themeBundles) || !course.themeBundles.length ||
      !hasItems(course.primaryIds, 2) || !hasItems(course.specialistIds, 2) ||
      !Array.isArray(course.proofPairs) || !course.proofPairs.length) return null;
  try {
    const ids = new Set(course.cases.map((item) => item.id));
    if (ids.size !== course.cases.length || ![...course.primaryIds, ...course.specialistIds].every((id) => ids.has(id)) ||
        !course.proofPairs.every((pair) => hasItems(pair, 2) && pair.every((id) => ids.has(id))) ||
        !textList(course.studyPrinciples) || course.studyPrinciples.length < 4) return null;
    const validModule = (item) =>
      isText(item.name) && isText(item.priority) && textList(item.notes) && textList(item.examples) &&
      item.examples.every((id) => ids.has(id)) && Array.isArray(item.core) && item.core.length > 0 &&
      item.core.every((row) => hasItems(row, 2) && textList(row));
    if (course.coreModules.map((item) => item.id).join("") !== "ABCD" || !course.coreModules.every(validModule)) return null;
    if (course.publicationStatus === "V8D review") {
      const [notice, recommendation] = course.shortVariants ?? [];
      if (!hasItems(course.shortVariants, 2) || notice?.id !== "N" || recommendation?.id !== "R" ||
          notice.legacyModule !== "C-event" || recommendation.legacyModule !== "A-recommend" ||
          !course.shortVariants.every(validModule)) return null;
      const guide = recommendation.openingGuide;
      if (!isText(guide?.principleZh) || !isText(guide.bridge) || !Array.isArray(guide.frames) || !guide.frames.length ||
          !guide.frames.every(({ sceneZh, en, pattern, fill, zh, caseId }) =>
            [sceneZh, en, pattern, fill, zh].every(isText) && en.includes(fill) && recommendation.examples.includes(caseId))) return null;
      if (!Array.isArray(course.alignedPhraseBank) || !course.alignedPhraseBank.length ||
          !course.alignedPhraseBank.every(({ topic, slot, en, zh }) => [topic, slot, en, zh].every(isText))) return null;
    }
    if (!course.themeBundles.every((item) => isText(item.id) && isText(item.name) && textList(item.use) &&
      Object.values(item.slots).length === 6 && Object.values(item.slots).every((row) => hasItems(row, 2) && textList(row)) &&
      hasItems(item.readySentences, 2) && textList(item.readySentences))) return null;
    if (!course.cases.every((item) => v8bFunctions[item.module] && ["past-paper", "original"].includes(item.kind) &&
      [item.id, item.title, item.taskZh, item.greeting, item.signoff, item.lessonZh, item.logicZh, item.sourceIntegrity].every(isText) &&
      item.source && typeof item.riskZh === "string" && Number.isInteger(item.wordCount) &&
      hasItems(item.paragraphsZh, 3) && textList(item.paragraphsZh) &&
      hasItems(item.paragraphs, 3) && item.paragraphs.every((paragraph) => Array.isArray(paragraph) &&
        paragraph.some(({ text }) => isText(text)) && paragraph.every(({ type, text }) =>
          segmentTypes.has(type) && (isText(text) || (type === "fixed" && typeof text === "string" && /^ +$/u.test(text))))) &&
      Object.values(item.slots).length > 0 && textList(Object.values(item.slots)))) return null;
  } catch {
    return null;
  }
  return course;
}

// The shared Part A reader consumes labelled phrases. Keep the original overlay and its essay segments intact.
export function v8bView(course) {
  const labelled = (key) => slotLabels[key] ?? key;
  const moduleView = (item) => ({
    id: item.id, title: item.name, lines: item.core, constraints: item.notes,
    zh: item.priority, related: item.examples, openingGuide: item.openingGuide,
  });
  return {
    format: course.format,
    version: course.publicationStatus === "V8D review" ? "V8D" : "V8B",
    alignedPhraseBank: course.alignedPhraseBank ?? [],
    studyPlan: { primaryComplete: course.primaryIds, specialistModules: course.specialistIds, proofPairs: course.proofPairs },
    blueprint: {
      common: {
        opening: "交代身份或来信背景＋写作目的",
        body: "完成题干任务＋给出具体信息或理由",
        ending: "说明下一步＋礼貌收束",
      },
      principles: course.studyPrinciples.slice(0, 4),
      modules: course.coreModules.map(moduleView),
      shortVariants: (course.shortVariants ?? []).map(moduleView),
    },
    scenes: course.themeBundles.map((item) => ({
      id: item.id, name: item.name, rank: item.rank, reason: item.use.join("、"), examples: item.readySentences,
      slots: Object.entries(item.slots).map(([key, [en, zh]]) => [labelled(key), en, zh]),
    })),
    cases: course.cases.map((item) => ({
      ...item,
      disclaimer: item.sourceIntegrity,
      slots: Object.entries(item.slots).map(([key, en]) => ({ role: labelled(key), en })),
    })),
  };
}
