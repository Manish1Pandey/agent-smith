import { calm, el, icon, prose, svg, tick } from "./dom.js";
import { createEditor } from "./editor.js";
import { player } from "./graph.js";
import { createTutor } from "./tutor.js";
import { createCheck } from "./check.js";
import { openModels } from "./models.js";

const main = document.getElementById("main"), shell = document.getElementById("shell"), side = document.getElementById("side");
const where = document.getElementById("where"), reviewLink = document.getElementById("review-link"), openSide = document.getElementById("open-side");
const PROMISE = [
  "Read, write and repair small programs. No experience needed.",
  "Send messages to a model, shape its answers and check them.",
  "Give a model tools, memory and your own pages to read.",
  "Draw a process as steps, with choices, loops, pauses and people.",
  "Test, secure, serve and repair agents that others depend on.",
  "Search your own documents by meaning, pick the right model for a job, and connect outside tools.",
  "Build one app with login, memory and limits, test it from outside, and know the steps to put it online.",
  "Judge designs, read the library itself, and build three complete systems.",
  "Train a tiny language model from zero, teach a ready one a new job, and give it the right pages to answer from.",
  "Check that a model is fair, serve many people, add a voice, and give a long job to an agent with limits.",
];
const STEPS = [["read", "Read"], ["guess", "Guess"], ["run", "Run"], ["break", "Break"], ["build", "Build"], ["remember", "Remember"]];
/** Some lessons have one more step, where the live model gets the learner's code. */
const stepsOf = lesson => lesson.real ? STEPS.toSpliced(5, 0, ["real", "Real"]) : STEPS;
let course = { stages: [], lessons: [] }, view = null, visit = 0;
const done = new Map();
/** Code that is not checked yet. It stays in this browser, so a reload never loses it. A new progress file starts without it. */
const drafts = {
  name: key => `code/${course.book}/${key}`,
  get(key) { try { return localStorage.getItem(this.name(key)); } catch { return null; } },
  set(key, text) { try { localStorage.setItem(this.name(key), text); } catch { /* private window or full: the page still works */ } },
  drop(key) { try { localStorage.removeItem(this.name(key)); } catch { /* nothing was stored */ } },
  /** Mastery was Stage 5 once. Its unsaved code follows it to Stage 7, one time, before the new Stage 5 can keep any. */
  move() {
    if (this.get("moved")) return;
    try {
      for (const old of Object.keys(localStorage).filter(k => k.startsWith(this.name("s5-0")))) {
        localStorage.setItem(old.replace("/s5-", "/s7-"), localStorage.getItem(old));
        localStorage.removeItem(old);
      }
    } catch { /* private window: nothing was stored */ }
    this.set("moved", "1");
  },
};

async function api(path, body) {
  let response;
  try {
    response = await fetch("/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { "X-AgentMaster": "1", ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
    });
  } catch { throw new Error("AgentMaster is not running. Double-click start.command, then press the button again. Your code is still here."); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Something went wrong. Reload the page and try again.");
  return data;
}
/** The tutor sees the open step and the code in its editor. */
const tutor = createTutor({ api, now: () => view && { id: view.id, title: view.lesson.title, step: view.step, code: view.code[view.step]?.() ?? "" } });
document.body.append(tutor.dom);
const button = (text, action, kind = "") => el("button", { type: "button", className: "btn " + kind, textContent: text, onclick: action });
const link = (text, href, kind = "") => el("a", { className: "btn " + kind, href, textContent: text });
const message = (kind, ...children) => el("div", { className: "msg " + kind }, ...children);
const say = (strong, text) => el("p", {}, el("strong", { textContent: strong }), text ? " " + text : "");
const ofStage = stage => course.lessons.filter(l => l.stage === stage);
/** The next useful lesson. A passed project proves its stage, so nobody is sent back there. */
const proved = stage => ofStage(stage).filter(l => l.gate).every(l => l.passed);
const nextTarget = () => {
  const open = l => l.open && !l.passed;
  const stage = course.stages.findIndex((_, s) => !proved(s));
  return (stage >= 0 && ofStage(stage).find(open)) || course.lessons.find(open);
};
const realTag = l => l.real && el("span", { className: "real-tag" + (l.real.done ? " done" : "") }, "Real model", l.real.done && el("span", { className: "vh" }, " practice done"));
const kindOf = (l, now) => [l.passed && "passed", l.gate && "project", l.id === now && "now"].filter(Boolean).join(" ");

async function refresh() {
  const [listing, due] = await Promise.all([api("lessons"), api("reviews")]);
  course = listing;
  drafts.move();
  reviewLink.textContent = due.length ? `Review ${due.length} due` : "Review";
  reviewLink.classList.toggle("due", due.length > 0);
  return due;
}
function frame(withSide, place) {
  shell.classList.toggle("with-side", withSide);
  openSide.hidden = !withSide;
  where.replaceChildren(...place);
}
function lessonList(stage, now) {
  return el("ol", { className: "rail" }, ofStage(stage).map(l => el("li", { className: kindOf(l, now) },
    el("button", { type: "button", disabled: !l.open, "aria-current": l.id === now && "page", onclick: () => { location.hash = l.id; document.querySelector("dialog[open]")?.close(); } },
      tick(), el("span", { textContent: (l.gate ? "Project: " : "") + l.title }, realTag(l), l.passed && el("span", { className: "vh" }, ", passed"))))));
}
function drawSide(stage, now) {
  const parts = () => [el("a", { className: "back", href: "#", textContent: "Course map", onclick: () => document.querySelector("dialog[open]")?.close() }), el("h2", { textContent: course.stages[stage] }), lessonList(stage, now)];
  side.replaceChildren(...parts());
  side.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  openSide.onclick = () => {
    const drawer = el("dialog", { className: "drawer", "aria-label": "Lessons in this stage" }, button("Close", () => drawer.close(), "quiet close"), ...parts());
    drawer.addEventListener("close", () => drawer.remove());
    drawer.addEventListener("click", e => e.target === drawer && drawer.close());
    document.body.append(drawer); drawer.showModal();
    drawer.querySelector("[aria-current]")?.scrollIntoView({ block: "center" });
  };
}

/** One small drawing for each stage: what a program looks like once you can do this. */
const MOTIFS = [
  { n: [[20, 40], [80, 40], [140, 40]], e: [[0, 1], [1, 2]] },
  { n: [[14, 40], [52, 40], [90, 40], [140, 16], [140, 40], [140, 64]], e: [[0, 1], [1, 2], [2, 3, 1], [2, 4], [2, 5, 1]] },
  { n: [[80, 40], [24, 14], [24, 66], [136, 14], [136, 66]], e: [[0, 1], [0, 2], [0, 3], [0, 4]] },
  { n: [[14, 40], [60, 40], [108, 14], [108, 66], [148, 40]], e: [[0, 1], [1, 2, 1], [1, 3, 1], [2, 4], [3, 4]], loop: "M108 6C100 -8 62 -6 60 30" },
  { n: [[14, 40], [60, 40], [104, 40], [148, 40], [104, 70]], e: [[0, 1], [2, 3], [1, 4], [4, 3]], broken: 2 },
  { n: [[16, 40], [58, 14], [58, 40], [58, 66], [104, 40], [146, 40]], e: [[0, 1, 1], [0, 2], [0, 3, 1], [1, 4, 1], [2, 4], [3, 4, 1], [4, 5]] },
  { n: [[20, 20], [20, 60], [66, 40], [110, 40], [148, 16], [148, 64]], e: [[0, 2], [1, 2], [2, 3], [3, 4], [3, 5]] },
  { n: [[16, 20], [16, 60], [52, 40], [84, 14], [84, 66], [116, 40], [150, 20], [150, 60]], e: [[0, 2], [1, 2], [2, 3], [2, 4], [3, 5], [4, 5], [5, 6, 1], [5, 7, 1], [3, 4]] },
  { n: [[20, 24], [20, 56], [80, 8], [80, 40], [80, 72], [144, 40]], e: [[0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 5], [3, 5], [4, 5]] },
  { n: [[16, 40], [58, 40], [96, 10], [96, 70], [146, 40]], e: [[0, 1], [1, 2, 1], [1, 3, 1], [1, 4]], loop: "M103 10C130 10 142 20 145 32" },
];
function motif(stage) {
  const { n, e, loop, broken } = MOTIFS[stage] || MOTIFS[0];
  return svg("svg", { class: "motif", viewBox: "0 -6 164 88", "aria-hidden": "true" },
    ...e.map(([a, b, maybe]) => svg("path", { d: `M${n[a]}L${n[b]}`, class: maybe ? "maybe" : "" })), ...(loop ? [svg("path", { d: loop, class: "maybe" })] : []),
    ...n.map(([cx, cy], i) => svg("circle", { cx, cy, r: 7, class: i === broken ? "broken" : "" })));
}

/* The course map */
function openMap() {
  view = null; tutor.leave(); document.title = "AgentMaster"; frame(false, []);
  const next = nextTarget(), passed = course.lessons.filter(l => l.passed).length, fresh = passed === 0;
  const here = next ? next.stage : -1;
  const stop = (name, stage) => {
    const list = ofStage(stage), count = list.filter(l => l.passed).length, closed = list.some(l => !l.open), before = stage > 0 && ofStage(stage - 1).find(l => l.gate);
    const full = count === list.length, through = proved(stage), now = stage === here;
    const titles = el("ol", { className: "titles", id: "titles-" + stage, hidden: !now }, list.map(l => el("li", { className: kindOf(l, next?.id) },
      el("button", { type: "button", disabled: !l.open, onclick: () => location.hash = l.id }, tick(), el("span", {}, (l.gate ? "Project: " : "") + l.title, realTag(l), l.passed && el("span", { className: "vh" }, ", passed"))))));
    const toggle = el("button", { type: "button", className: "fold", "aria-expanded": String(now), "aria-controls": titles.id, onclick: () => {
      titles.hidden = !titles.hidden; toggle.setAttribute("aria-expanded", String(!titles.hidden));
    } }, name, icon("M3 6l5 5 5-5"));
    const tally = full ? "All passed" : through ? `Project passed, ${count} of ${list.length} done` : count ? `${count} of ${list.length} passed` : `${list.length} lessons`;
    return el("li", { className: ["stop", full ? "full" : through ? "through" : now ? "here" : "", through && "crossed", closed && "closed"].filter(Boolean).join(" ") },
      el("div", { className: "station", "aria-hidden": "true" }, full ? icon("M3 8.5l3.2 3.2L13 5") : String(stage)),
      el("div", { className: "stop-body" },
        el("div", { className: "stop-head" }, el("h2", {}, toggle), el("span", { className: "tally", textContent: tally }),
          !full && el("p", { textContent: PROMISE[stage] })),
        motif(stage),
        el("ol", { className: "chain" }, list.map((l, i) => el("li", { className: kindOf(l, next?.id) },
          el("button", { type: "button", className: "dot", disabled: !l.open, title: l.title, "aria-label": `${l.gate ? "Project: " : ""}${l.title}${l.passed ? ", passed" : l.open ? "" : ", locked"}`,
            onclick: () => location.hash = l.id, textContent: l.gate ? l.title : i + 1 })))),
        closed && before && el("p", { className: "locked-note", textContent: stage === here + 1 ? `Opens when you pass “${before.title}”. Know this already? Go straight to the project.` : `Opens after “${before.title}”.` }),
        titles));
  };
  main.replaceChildren(el("div", { className: "map" },
    el("section", { className: "intro" },
      el("div", {}, el("h1", { tabIndex: -1, textContent: fresh ? "Your first line of code leads to agents people rely on." : next ? `${passed} of ${course.lessons.length} passed. Keep going.` : "You have built every project." }),
        el("p", { className: "lead", textContent: fresh ? "Learn LangChain and LangGraph by building with them, and then train small models of your own. Your code really runs, on this computer, from the first minute." : next ? "Every stage ends with a project. Pass it, and the next one opens." : course.lessons.some(l => l.real && !l.real.done) ? "Some lessons marked “Real model” still wait for you. After them, build something of your own that somebody needs." : "Now build something of your own that somebody needs." })),
      next && el("div", { className: "next-up" }, el("p", { textContent: fresh ? "Start here" : "Next on your route" }), el("h2", { textContent: next.title }),
        link(fresh ? "Start the first lesson" : next.gate ? "Open the project" : "Continue", "#" + next.id, "main"), fresh && el("a", { className: "start-check", href: "#check", textContent: "Or first see what you can do already" }))),
    el("ol", { className: "route" }, course.stages.map(stop))));
}

/* Running code */
function showCases(result) {
  const { cases, good, goal, hidden, reached } = result, some = cases.length > 0;
  const next = !some ? result.failed || "" : !hidden ? `The goal is ${goal}. Read the ones that failed before you change anything.` : reached ? "You reached the goal, and your code also works on questions you never saw." : "You reached the goal here, but not yet on the hidden questions.";
  return [message(reached ? "good" : some ? "" : "bad", say(some ? `${good} of ${cases.length} good.` : "It could not start.", next)),
    hidden && el("div", { className: "hidden-cases" }, el("p", {}, el("b", { textContent: `Hidden questions: ${hidden.good} of ${hidden.cases} good. ` }), `The goal is ${hidden.goal}.`),
      hidden.about.length > 0 && el("p", { textContent: "Missed:" }), hidden.about.length > 0 && el("ul", {}, hidden.about.map(a => el("li", { textContent: a }))),
      !reached && el("p", { className: "soft", textContent: "They stay hidden, because code that is written for known questions can fail on every other one. Improve the general rule, not single cases." })),
    el("ol", { className: "cases" }, cases.map(c => el("li", { className: c.good ? "ok" : "no" }, el("div", { className: "asked" }, el("b", { textContent: c.good ? "Good" : "Not good" }), el("span", { textContent: c.name })),
      c.got && el("p", { className: "got", textContent: c.got }), c.why && el("p", { className: "because", textContent: c.why }))))];
}
function showResult(box, result, code, checking) {
  box.replaceChildren();
  code.markError(result.error?.line);
  for (const p of result.pictures || []) box.append(el("figure", { className: "drawn" }, el("img", { src: "data:image/png;base64," + p.data, alt: `The picture ${p.name} that your program saved` }), el("figcaption", { textContent: p.name })));
  if (result.cases && !result.error) box.append(...showCases(result).filter(Boolean));
  if (result.error) box.append(message("bad", say(result.error.line ? `Line ${result.error.line} stopped the program.` : "The program stopped."), el("p", { textContent: result.error.plain }),
    el("p", { className: "raw", textContent: `${result.error.type}: ${result.error.message}` })));
  else if (result.passed === true) box.append(message("good", say("Correct.", "Every check passed.")));
  else if (result.passed === false) box.append(message("bad", say("Not yet."), el("p", { style: "white-space:pre-line", textContent: result.failed })));
  if (result.output) box.append(el("div", {}, el("span", { className: "label", textContent: "Printed" }), el("pre", { className: "printed", tabIndex: 0, textContent: result.output })));
  if (result.notes) box.append(el("div", {}, el("span", { className: "label", textContent: "Warnings and other messages" }), el("pre", { className: "printed", tabIndex: 0, textContent: result.notes })));
  else if (!result.output && !result.error && !checking) box.append(message("", el("p", { textContent: "It ran without errors and printed nothing." })));
  if (result.graph) box.append(el("div", {}, el("span", { className: "label", textContent: "Your graph" }), player(result.graph, result.steps, result.runs)));
}
/** Code on the left. Beside it, what to do and the result take turns, so code and result are seen together. */
function workbench({ lesson, part, original, label, check, real, saved, guide, onResult, onEdit }) {
  const key = lesson.id + "/" + part, first = original.replace(/^\n+|\s+$/g, "") + "\n";
  const started = (part === "build" && lesson.mine.code) || saved || first;
  const box = el("div", { className: "result" }), spoken = el("p", { className: "vh", role: "status" });
  const code = createEditor({ doc: drafts.get(key) ?? started, label, onRun: () => (check || real ? checkButton : runButton).click(), onChange: text => { drafts.set(key, text); reset.hidden = text === first; onEdit?.(); } });
  const show = what => { dom.dataset.show = what; tabs.forEach(t => t.setAttribute("aria-pressed", String(t.dataset.for === what))); };
  const tabs = [["task", "What to do"], ["result", "Result"]].map(([what, text]) => el("button", { type: "button", "data-for": what, textContent: text, onclick: () => show(what) }));
  const go = action => async event => {
    const pressed = event.currentTarget;
    if (pressed.getAttribute("aria-busy") === "true") return;
    const pair = [runButton, checkButton].filter(Boolean);
    pair.forEach(b => b !== pressed && (b.disabled = true)); pressed.setAttribute("aria-busy", "true"); spoken.textContent = "Running";
    if (real) { box.replaceChildren(el("p", { className: "waiting", textContent: `The real model is answering ${lesson.real.cases} cases, and then hidden ones if you reach the goal. This can take about a minute.` })); show("result"); }
    try {
      const sent = code.value, result = await api(`lessons/${lesson.id}/${action}`, { code: sent });
      if (action !== "run" && view?.lesson === lesson && drafts.get(key) === sent) drafts.drop(key);   // the server has it now, and nothing newer was typed
      showResult(box, result, code, action !== "run"); show("result");
      spoken.textContent = box.querySelector(".msg")?.textContent || "It ran. Printed: " + result.output.slice(0, 300);
      await onResult?.(result, action, box, sent);
    } catch (error) { box.replaceChildren(message("bad", el("p", { textContent: error.message }))); show("result"); spoken.textContent = error.message; }
    finally {
      pair.forEach(b => b.disabled = false); pressed.removeAttribute("aria-busy");
      const wide = matchMedia("(min-width:1000px)").matches, seen = (wide ? dom : box).getBoundingClientRect().top;
      if (dom.isConnected && (wide ? seen > 90 : seen > innerHeight - 260 || seen < 60)) scrollTo({ top: scrollY + seen - 76, behavior: calm() ? "auto" : "smooth" });
    }
  };
  const keys = el("kbd", { textContent: /Mac/.test(navigator.platform) ? "⌘ Enter" : "Ctrl Enter" });
  const runButton = el("button", { type: "button", className: "btn " + (check ? "" : "main"), onclick: go("run") }, "Run", !check && keys);
  const checkButton = (check || real) && el("button", { type: "button", className: "btn main", onclick: go(real ? "real" : "check") }, real ? "Try the real model" : "Check my answer", keys);
  const reset = button("Start over", () => { code.value = first; box.replaceChildren(waiting()); show("task"); }, "quiet");
  const waiting = () => el("p", { className: "waiting", textContent: real ? "Try the real model, and you will see here what it answered." : check ? "Check your answer, and you will see here what happened." : "Run the code, and you will see here what happened." });
  box.append(waiting()); reset.hidden = code.value === first;
  const dom = el("div", { className: "bench" }, el("div", { className: "tabs", role: "group", "aria-label": "Beside the code" }, tabs), el("div", { className: "guide" }, guide),
    el("div", { className: "work" }, el("div", { className: "row tools" }, checkButton, !real && runButton, reset), el("div", { className: "code" }, code.dom)), el("div", { className: "outcome" }, spoken, box));
  show("task");
  if (view?.lesson === lesson) view.code[part] = () => code.value;
  return { code, dom, box };
}
function recallCard(lesson, number, item, after) {
  const row = el("div", { className: "row" }), card = el("div", { className: "card" }, el("h3", { textContent: item.q }), row);
  const save = remembered => async () => {
    const pair = [...row.querySelectorAll("button")];
    pair.forEach(b => b.disabled = true);
    row.querySelector(".soft")?.remove();
    try {
      await api("reviews", { lesson, question: number, remembered });
      row.replaceChildren(el("p", { className: "soft", role: "status", textContent: remembered ? "Good." : "Saved. It comes back tomorrow." }));
      after?.(remembered);
    } catch (error) { pair.forEach(b => b.disabled = false); row.append(el("p", { className: "soft", role: "alert", textContent: error.message })); }
  };
  row.append(button("Show the answer", () => {
    const knew = button("I knew it", save(true)), missed = button("I missed it", save(false));
    card.insertBefore(el("p", { className: "told", textContent: item.a }), row); row.replaceChildren(knew, missed); knew.focus();
  }));
  return card;
}

/** The stage's route, with the line running on from the lesson that was just passed. */
function strip(stage, id) {
  const list = ofStage(stage), at = list.findIndex(l => l.id === id), after = list[at + 1];
  return el("div", { className: "strip" }, el("ol", { className: "chain", "aria-hidden": "true" }, list.map((l, i) => el("li", { className: `${kindOf(l)} ${i === at ? "just" : i === at + 1 ? "onward" : ""}` }, el("span", { className: "dot", textContent: l.gate ? "Project" : i + 1 })))),
    el("p", { textContent: `${list.filter(l => l.passed).length} of ${list.length} passed in this stage.` + (after ? ` After this comes “${after.title}”.` : "") }));
}
/** A whole stage is proved: the one moment that takes over the screen. */
function celebrate(stage) {
  const last = stage === course.stages.length - 1, onward = !last && ofStage(stage + 1).find(l => l.open && !l.passed);
  const party = el("dialog", { className: "party", "aria-labelledby": "party-title" },
    el("div", { className: "party-in" },
      el("ol", { className: "line", "aria-hidden": "true" }, course.stages.map((_, s) => el("li", { className: s === stage ? "won" : s === stage + 1 ? "opens" : proved(s) ? "past" : "" }, el("span", {}, proved(s) ? icon("M3 8.5l3.2 3.2L13 5") : String(s))))),
      el("h2", { id: "party-title", textContent: last ? "You finished the last stage." : `You passed ${course.stages[stage]}.` }),
      el("p", { className: "lead" }, last ? "You can build agents, train a small model, and give a long job to an agent with limits. Now build something of your own that somebody needs." : "Your code did this, under test. This is what you can do now:"),
      !last && el("p", { className: "can", textContent: PROMISE[stage].replace(" No experience needed.", "") }),
      el("div", { className: "row" }, el("button", { type: "button", className: "btn main", autofocus: true, textContent: onward ? `Start ${course.stages[stage + 1]}` : "See your whole route", onclick: () => { party.close(); location.hash = onward ? onward.id : ""; } }), button("Stay here", () => party.close(), "quiet"))));
  party.addEventListener("close", () => party.remove());
  document.body.append(party); party.showModal();
}

/* One lesson, one step at a time */
/** Videos by other people. They play here in the page. Nothing is loaded from YouTube before a click, and only one plays at a time.
    Leaving the step puts the play button back, because a player that returns to the page would start by itself. */
let stopVideo = null;
function watch({ videos, videos_checked }) {
  if (!videos) return null;
  const clock = s => (s >= 3600 ? [Math.floor(s / 3600), String(Math.floor(s / 60) % 60).padStart(2, "0")] : [Math.floor(s / 60)]).concat(String(s % 60).padStart(2, "0")).join(":");
  const card = v => {
    const screen = el("div", { className: "screen" });
    const play = el("button", { type: "button", className: "play", "aria-label": `Play the video ${v.title}`, onclick: () => {
      if (!navigator.onLine) return screen.replaceChildren(play, el("p", { className: "soft", role: "status", textContent: "A video needs the internet, and this computer is offline. The lesson works without it." }));
      stopVideo?.(); stopVideo = () => screen.replaceChildren(play);
      const frame = el("iframe", { title: v.title, src: `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0&start=${v.start}`, allow: "autoplay; encrypted-media; fullscreen; picture-in-picture", referrerPolicy: "strict-origin-when-cross-origin" });
      frame.allowFullscreen = true; screen.replaceChildren(frame, button("Close the video", () => { screen.replaceChildren(play); stopVideo = null; play.focus(); }, "quiet")); screen.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" }); frame.focus({ preventScroll: true });
    } }, icon("M5 3l8 5-8 5z"), el("span", {}, el("b", { textContent: v.title }), el("span", { className: "soft", textContent: [v.channel, v.language !== "English" && v.language, v.uploaded.slice(0, 4), v.start ? `starts at ${clock(v.start)} of ${clock(v.seconds)}` : clock(v.seconds)].filter(Boolean).join(" · ") })));
    screen.append(play);
    return el("li", {}, screen, prose(v.why), v.warning && el("p", { className: "older" }, el("b", { textContent: "Differs from this lesson: " }), v.warning));
  };
  return el("section", { className: "watch", "aria-label": "Videos" }, el("h2", { textContent: "Watch someone explain it" }),
    videos.length ? [el("ul", {}, videos.map(card)),
      el("p", { className: "soft", textContent: `Made by other people, and not needed for the lesson. When you press play, the video comes from YouTube. We chose them by title, description and chapters in ${videos_checked}, and did not watch them to the end. If a video and this lesson disagree, trust what your own code does.` })]
      : el("p", { className: "soft", textContent: "We looked and found no video that really teaches this. The lesson has everything you need." }));
}
const PANEL = {
  read: ({ lesson }) => el("div", { className: "read" },
    el("div", {}, el("div", { className: "problem" }, prose(lesson.problem)), el("h2", { textContent: "How it works" }), prose(lesson.explain), watch(lesson)),
    el("figure", { className: "picture", style: "margin:0" }, el("ol", { "aria-label": "In short", className: lesson.picture_kind === "list" ? "plain" : "" }, lesson.picture.map((text, i) => {
      const ways = text.split(" | ");
      return el("li", { style: `--i:${i}`, className: ways[1] ? "fork" : "" }, ways[1] ? ways.map(w => el("span", { textContent: w })) : text);
    })))),
  guess: ({ lesson, finish }) => {
    const answer = el("div", { "aria-live": "polite" });
    const options = lesson.predict.options.map((text, i) => el("button", { type: "button", className: "option", onclick: () => {
      const right = i === lesson.predict.answer;
      options.forEach((o, k) => { o.disabled = true; if (k === lesson.predict.answer) o.classList.add("right"); });
      if (!right) options[i].classList.add("missed");
      answer.replaceChildren(message(right ? "good" : "", say(right ? "Yes." : "Not this time."), prose(lesson.predict.why)));
      finish();
    } }, el("b", { textContent: "ABCDEF"[i], "aria-hidden": "true" }), el("span", { textContent: text })));
    const code = createEditor({ doc: lesson.run.code.trim(), label: "Example code, for reading", readOnly: true });
    return el("div", { className: "bench plain-bench" }, el("div", { className: "guide" }, el("h2", { textContent: "What will happen?" }), prose(lesson.predict.question), el("div", { className: "options" }, options), answer),
      el("div", { className: "work" }, el("div", { className: "code" }, code.dom)));
  },
  run: ({ lesson, finish }) => {
    const change = () => prose(lesson.change);
    return workbench({ lesson, part: "run", original: lesson.run.code, label: "Example code", onResult: (result, action, box) => {
      finish(); box.append(el("div", { className: "hint" }, el("span", { textContent: "Now change it" }), change()));
    }, guide: [el("h2", { textContent: "Run it, then change it" }), el("p", { textContent: "First run it as it is. Then try this:" }), change(), keysNote()] }).dom;
  },
  break: ({ lesson, finish }) => {
    const original = lesson.break.code.trim();
    const bench = workbench({ lesson, part: "break", original: lesson.break.code, label: "Broken code", onResult: (result, action, box) => {
      finish(); if (bench.code.value.trim() === original) box.append(message("", say("Why it broke"), prose(lesson.break.why), el("p", { className: "soft", textContent: "Now repair the code and run it again." })));
    }, guide: [el("h2", { textContent: "Break it on purpose" }), el("p", { textContent: "Something here is wrong. Read it, say what you expect, and run it. Then repair it." })] });
    return bench.dom;
  },
  build: ({ lesson, finish, id }) => {
    const mine = view;
    const help = el("div", { className: "help", "aria-live": "polite" });
    let hints = 0;
    const fail = error => help.append(message("bad", el("p", { textContent: error.message })));
    const hintButton = button("Give me a hint", async () => {
      hintButton.disabled = true;
      try { const { hint } = await api(`lessons/${id}/hints/${hints + 1}`); hints++; help.append(el("div", { className: "hint" }, el("span", { textContent: `Hint ${hints} of 3` }), prose(hint))); }
      catch (error) { fail(error); }
      hintButton.disabled = false; hintButton.hidden = hints === 3;
    });
    const answerButton = button("Show the answer", async () => {
      try {
        const { solution } = await api(`lessons/${id}/solution`);
        answerButton.remove(); help.querySelector(".msg")?.remove();
        help.append(el("div", {}, el("span", { className: "label", textContent: "One good answer" }), el("div", { className: "code" }, createEditor({ doc: solution.trim(), label: "One good answer", readOnly: true }).dom)));
      } catch (error) { help.querySelector(".msg")?.remove(); help.append(message("", el("p", { textContent: error.message }))); }
    }, "quiet");
    const backButton = button("Bring back my passed code", () => { bench.code.value = lesson.mine.passed_code.trim() + "\n"; }, "quiet");
    const offer = () => backButton.hidden = !lesson.mine.passed_code || bench.code.value.trim() === lesson.mine.passed_code.trim();
    const bench = workbench({ lesson, part: "build", original: lesson.exercise.starter, label: "Your answer", check: true, onEdit: () => offer(), onResult: async (result, action, box, sent) => {
      if (action !== "check") return;
      if (result.passed) { lesson.mine.passed_code = sent; if (view?.id === id) view.lesson.mine.passed_code = sent; }
      offer();
      const known = proved(lesson.stage), first = !course.lessons.find(l => l.id === id)?.passed;
      await refresh(); if (view?.id === id) drawSide(lesson.stage, id);
      if (!result.passed) return;
      delete mine.panels.real; mine.real = null;
      finish();
      if (first) box.querySelector(".msg.good")?.append(strip(lesson.stage, id));
      if (!known && proved(lesson.stage) && view?.id === id) celebrate(lesson.stage);
    }, guide: [el("h2", { textContent: lesson.gate ? "Build the project" : "Your turn" }), prose(lesson.exercise.task), el("div", { className: "row" }, hintButton, answerButton, backButton), help] });
    offer();
    return bench.dom;
  },
  real: ({ lesson, finish, id, real }) => {
    const heading = el("h2", { textContent: "Now with the real model" });
    if (real.locked) return el("div", { className: "read" }, el("div", {}, heading, el("p", { textContent: "Here your code works with the live model on this computer, which nobody can script. Pass Build first." }), button("Go to Build", () => go(id, "build"), "main")));
    const help = el("div", { className: "help", "aria-live": "polite" });
    const answerButton = button("Show the answer", async () => {
      try {
        const { solution, why } = await api(`lessons/${id}/real/solution`);
        answerButton.remove();
        help.replaceChildren(el("div", {}, el("span", { className: "label", textContent: "One good answer" }), el("div", { className: "code" }, createEditor({ doc: solution.trim(), label: "One good answer", readOnly: true }).dom)), el("div", { className: "hint" }, el("span", { textContent: "What this shows" }), prose(why)));
      } catch (error) { help.replaceChildren(message("", el("p", { textContent: error.message }))); }
    }, "quiet");
    const ownButton = real.own && real.own.trim() !== real.starter.trim() && button("Use my Build code", () => { bench.code.value = real.own.trim() + "\n"; bench.code.dom.scrollIntoView({ block: "nearest" }); }, "quiet");
    const best = el("p", { className: "soft" }), tell = () => { const r = lesson.real; best.textContent = `Goal: ${r.goal} of ${r.cases} good${r.best == null ? "" : `, and your best is ${r.best}`}. Then ${r.hidden_cases} hidden questions follow, with a goal of ${r.hidden_goal}${r.hidden == null ? "" : `, and your best is ${r.hidden}`}.`; };
    tell();
    const bench = workbench({ lesson, part: "real", original: real.starter, saved: real.code, label: "Code for the real model", real: true, onResult: async (result, action, box) => {
      lesson.real.best = Math.max(lesson.real.best ?? 0, result.good);
      if (result.hidden) lesson.real.hidden = Math.max(lesson.real.hidden ?? 0, result.hidden.good);
      tell();
      if (result.reached) { finish(); box.append(el("div", { className: "hint" }, el("span", { textContent: "What this shows" }), prose(result.why))); }
      await refresh(); if (view?.id === id) drawSide(lesson.stage, id);
    }, guide: [heading, prose(real.task), best, el("p", { className: "soft", textContent: "A run takes about a minute. The model always takes its likeliest words, so the same code gives nearly the same result each time. This practice is not needed to open the next stage." }), el("div", { className: "row" }, ownButton, answerButton), help] });
    return bench.dom;
  },
  remember: ({ lesson, finish, id }) => {
    let left = lesson.recall.length;
    return el("div", {}, el("h2", { textContent: "Say it in your own words" }), el("p", { className: "soft", textContent: "Answer aloud before you look. What you miss comes back after 1, 3, 7 and 21 days." }),
      lesson.recall.map((r, i) => recallCard(id, i, r, () => --left || finish())));
  },
};
const keysNote = () => el("p", { className: "keys", textContent: "In the code, Tab adds spaces. To leave it with the keyboard, press Esc and then Tab." });

async function openLesson(id, step, still) {
  if (view?.id === id) return showStep(step || view.step);
  view = null;
  main.replaceChildren(el("div", { className: "wait-line", role: "status", "aria-label": "Opening the lesson" }));
  const lesson = await api("lessons/" + id);
  if (!still()) return;
  const ready = done.get(id) || new Set([...(lesson.mine.passed ? STEPS.map(s => s[0]) : []), ...(lesson.real?.done ? ["real"] : [])]);
  done.set(id, ready);
  view = { id, lesson, ready, panels: {}, code: {}, step: null, real: null };
  document.title = lesson.title + " · AgentMaster";
  const mates = ofStage(lesson.stage);
  frame(true, [el("span", { className: "long", textContent: course.stages[lesson.stage] + ", " }), `lesson ${mates.findIndex(l => l.id === id) + 1} of ${mates.length}`]); drawSide(lesson.stage, id);
  view.steps = el("ol", { className: "steps" + (lesson.real ? " seven" : ""), "aria-label": "Steps of this lesson" }, stepsOf(lesson).map(([key, name]) => el("li", { "data-step": key },
    el("button", { type: "button", onclick: () => go(id, key) }, tick(), name))));
  view.area = el("div"); view.foot = el("div", { className: "foot" });
  main.replaceChildren(el("article", { className: "lesson" },
    el("header", { className: "lesson-head" }, el("h1", { tabIndex: -1, textContent: lesson.title }),
      lesson.needs === "scripted" && el("p", { className: "soft", textContent: "The model in this lesson replies from a script, so your results are the same every time." + (lesson.real ? " In the step Real, the live model answers." : "") }),
      lesson.needs === "training" && el("p", { className: "soft", textContent: "The example trains or opens a small model on this computer, without Ollama. It can take up to two minutes, and up to five on a slower computer. Close other large programs first." }),
      lesson.needs === "model" && el("p", { className: "soft", textContent: (lesson.models ? `This lesson uses ${lesson.models.join(" and ")} on this computer.` : "This lesson talks to the real model on this computer.") + " Ollama must be running, and the first answer can take a while." }),
      lesson.models && el("p", { className: "soft" }, "To get a model that you do not have, see the page ", el("a", { href: "#models", textContent: "Models" }), ".")),
    view.steps, view.area), view.foot);
  showStep(step || (lesson.gate && lesson.mine.code ? "build" : "read"), true);
}
const go = (id, step) => { const hash = `#${id}/${step}`; location.hash === hash ? route() : location.hash = hash; };
function markSteps() {
  for (const li of view.steps.children) {
    const key = li.dataset.step, b = li.firstElementChild;
    li.classList.toggle("done", view.ready.has(key));
    key === view.step ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current");
    b.setAttribute("aria-label", stepsOf(view.lesson).find(s => s[0] === key)[1] + (view.ready.has(key) ? ", done" : ""));
  }
}
function drawFoot() {
  const steps = stepsOf(view.lesson), i = steps.findIndex(s => s[0] === view.step), all = course.lessons, at = all.findIndex(l => l.id === view.id), after = all[at + 1], { id, step, ready } = view;
  const back = i > 0 ? button("Back", () => go(id, steps[i - 1][0]), "quiet") : link("Course map", "#", "quiet");
  let on;
  if (i < steps.length - 1) on = button("Next: " + steps[i + 1][1], () => go(id, steps[i + 1][0]), step === "read" || ready.has(step) ? "main" : "");
  else if (!all[at].passed) on = button("Finish the exercise", () => go(id, "build"), "main");
  else if (after?.open) on = link((after.gate ? "Next project: " : "Next lesson: ") + after.title, "#" + after.id, "main");
  else on = link("Back to the course map", "#", "main");
  view.foot.replaceChildren(back, tutor.opener, on);
}
function showStep(step, first = false) {
  if (!stepsOf(view.lesson).some(s => s[0] === step)) step = "read";
  const { id, lesson, ready } = view, mine = view;
  if (step === "real" && !view.real) {
    const passed = course.lessons.find(l => l.id === id)?.passed;
    (passed ? api(`lessons/${id}/real`) : Promise.resolve({ locked: true })).then(real => { mine.real = real; if (view === mine && location.hash === `#${id}/real`) showStep("real", first); })
      .catch(error => { if (view === mine) view.area.replaceChildren(message("bad", el("p", { textContent: error.message }))); });
    return;
  }
  if (step !== view.step) { stopVideo?.(); stopVideo = null; }
  view.step = step;
  if (step === "read") ready.add("read");
  view.panels[step] ||= el("section", { className: "panel" }, PANEL[step]({ id, lesson, real: view.real, finish: () => { ready.add(step); if (view === mine) { markSteps(); drawFoot(); } } }));
  const panel = view.panels[step];
  panel.classList.remove("enter"); view.area.replaceChildren(panel); panel.offsetWidth; panel.classList.add("enter");
  markSteps(); drawFoot(); tutor.draw();
  const current = view.steps.querySelector("[aria-current]"), strip = view.steps;
  strip.scrollLeft = current.offsetLeft - strip.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  if (first) { scrollTo(0, 0); main.querySelector("h1").focus({ preventScroll: true }); }
  else {
    const top = strip.getBoundingClientRect().top + scrollY - 84;
    if (scrollY > top) scrollTo(0, top);
    const heading = panel.querySelector("h2"); heading.tabIndex = -1; heading.focus({ preventScroll: true });
  }
}

/* Today's review, one card at a time */
async function openReview(still) {
  view = null; tutor.leave(); document.title = "Review · AgentMaster"; frame(false, []);
  const due = await refresh(), total = due.length, slot = el("div", { "aria-live": "polite" }), count = el("p", { className: "lead" }), plan = el("aside", { className: "plan", "aria-label": "What comes back, and when" });
  const drawPlan = async () => {
    const all = await api("reviews/plan"), later = all.filter(q => q.days > 0), day = n => n === 1 ? "tomorrow" : `in ${n} days`;
    plan.replaceChildren(el("h2", { textContent: "How a memory gets strong" }), el("p", { className: "soft", textContent: "A question you miss waits here. Each time you know it, it waits longer. After the last stop it is yours." }),
      el("ol", { className: "gaps" }, [1, 3, 7, 21].map((days, step) => { const n = all.filter(q => q.step === step).length; return el("li", { className: n ? "busy" : "" }, el("b", { textContent: n }), el("span", { textContent: days === 1 ? "1 day" : days + " days" })); })),
      later.length ? el("ul", { className: "later" }, later.slice(0, 6).map(q => el("li", {}, el("span", { textContent: q.title }), el("span", { className: "soft", textContent: day(q.days) }))), later.length > 6 && el("li", { className: "soft", textContent: `and ${later.length - 6} more` }))
        : el("p", { className: "soft", textContent: all.length ? "Nothing else is waiting." : "No questions are waiting. They come from the Remember step at the end of each lesson." }));
  };
  const show = n => {
    if (n === total) {
      count.textContent = total ? "That was everything for today." : "Go on learning. When something is due, the number appears at the top of every page.";
      const next = nextTarget();
      return slot.replaceChildren(next ? link("Go on: " + next.title, "#" + next.id, "main") : link("Course map", "#", "main"));
    }
    const d = due[n];
    count.textContent = `Question ${n + 1} of ${total}, from “${d.title}”`;
    slot.replaceChildren(recallCard(d.lesson, d.question, d, async () => { await Promise.all([refresh(), drawPlan()]); slot.append(el("div", { className: "wrap-up" }, button(n + 1 < total ? "Next question" : "Finish", () => show(n + 1), "main"))); slot.querySelector(".wrap-up .btn").focus(); }));
  };
  await drawPlan();
  if (!still()) return;
  main.replaceChildren(el("div", { className: "review" }, el("div", {}, el("h1", { tabIndex: -1, textContent: total ? "What do you still know?" : "Nothing to review today" }), count, slot), plan));
  show(0); scrollTo(0, 0); main.querySelector("h1").focus({ preventScroll: true });
}

/* Pages beside the lessons */
const check = createCheck({ api, main, button, link, message, showResult, drafts, refresh, titleOf: id => course.lessons.find(l => l.id === id)?.title ?? id });
const PAGES = { check: ["Skill check", still => check.open(still)], models: ["Models", still => openModels({ api, main, still })] };
async function openPage(id, still) {
  view = null; tutor.leave(); frame(false, []); document.title = PAGES[id][0] + " · AgentMaster";
  await refresh(); await PAGES[id][1](still);
}
async function route() {
  const [id, step] = location.hash.slice(1).split("/");
  if (id === "main") return;
  const turn = ++visit, still = () => turn === visit;   // a late answer never draws over the page that was opened after it
  check.stop();
  document.querySelectorAll(".bar nav a").forEach(a => a.getAttribute("href") === "#" + id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  try {
    if (PAGES[id]) return await openPage(id, still);
    if (id === "review") return await openReview(still);
    if (view?.id === id && id) return showStep(step || view.step);
    await refresh();
    if (!still()) return;
    const lesson = course.lessons.find(l => l.id === id);
    if (lesson?.open) return await openLesson(id, step, still);
    openMap(); scrollTo(0, 0); main.querySelector("h1").focus({ preventScroll: true });
  } catch (error) {
    if (!still()) return;
    frame(false, []); view = null; tutor.leave();
    main.replaceChildren(el("div", { className: "trouble" }, el("h1", { textContent: "The course could not open" }), el("p", { textContent: error.message }), button("Reload", () => location.reload(), "main")));
  }
}
document.querySelector(".skip").addEventListener("click", event => { event.preventDefault(); main.focus(); });
addEventListener("hashchange", route);
route();
