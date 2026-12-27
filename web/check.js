// The skill check: ten tasks without help. What was right is shown only after the check is finished.
import { el, prose, tick } from "./dom.js";
import { createEditor } from "./editor.js";

const NAMES = { before: ["Before the course", "Shows where you start. If you have never programmed, skip what you do not know. That is quick, and it is a true answer."],
  after: ["After Stage 4", "Other tasks, the same skills. They come from Stages 0 to 4, so take it when you have passed the project “Break and repair”."],
  later: ["Two weeks later", "Your first tasks again. What you can still do now is really yours."] };
const SURE = [[1, "I am guessing"], [2, "Fairly sure"], [3, "Sure"]];

export function createCheck({ api, main, button, link, message, showResult, drafts, refresh, titleOf }) {
  let clock = null, here = () => true;   // here() is false when the learner has gone to another page
  const stop = () => { clearInterval(clock); clock = null; };

  async function open(still = here) {
    here = still; stop();
    const data = await api("proof");
    if (!still()) return;
    return data.tasks.length ? sit(data) : overview(data);
  }
  function overview({ checks }) {
    const finished = checks.filter(c => c.finished), notice = el("div", { "aria-live": "polite" });
    const start = c => button("Start", async () => { try { await api("proof/start/" + c.kind, {}); await open(); } catch (error) { notice.replaceChildren(message("bad", el("p", { textContent: error.message }))); } }, "main");
    const count = c => `${c.skills.filter(s => s.passed).length} of ${c.skills.length}`;
    const card = c => el("li", { className: c.finished ? "past" : c.closed ? "" : "ready" }, el("h2", { textContent: NAMES[c.kind][0] }),
      c.finished ? el("p", { className: "count" }, el("b", { textContent: count(c) }), " tasks solved alone") : el("p", { textContent: NAMES[c.kind][1] }),
      c.finished ? el("p", { className: "soft", textContent: new Date(c.finished).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) }) : c.closed ? el("p", { className: "soft", textContent: c.closed }) : start(c),
      c.late > 0 && el("p", { className: "soft", textContent: `${c.late} ${c.late === 1 ? "lesson was" : "lessons were"} passed before it, so it does not show the very start.` }));
    main.replaceChildren(el("div", { className: "wide-page" }, el("h1", { tabIndex: -1, textContent: "What can you do without help?" }),
      el("p", { className: "lead", textContent: "Ten small programs to write, in three checks. During a check the course gives no hints, answers or tutor. Please use no notes and no other AI either: only you would be misled." }),
      el("ol", { className: "sittings" }, checks.map(card)), notice,
      finished.length > 0 && [el("h2", { textContent: "Skill by skill" }), table(finished),
        el("h2", { textContent: "Share your results, if you want" }), el("p", { textContent: "The course never sends anything. This saves a small file with what you see here, the minutes, and how sure you were. It has no name and none of your code. Open it and read it before you give it to someone." }), save()]));
    main.querySelector("h1").focus({ preventScroll: true }); scrollTo(0, 0);
  }
  const table = finished => el("div", { className: "scroll", tabIndex: 0, role: "region", "aria-label": "Results for each skill" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", { scope: "col", textContent: "Skill" }), finished.map(c => el("th", { scope: "col", textContent: NAMES[c.kind][0] })))),
    el("tbody", {}, finished[0].skills.map((s, i) => el("tr", {}, el("th", { scope: "row" }, s.name, !finished.at(-1).skills[i].passed && el("span", { className: "again" }, "Learn it in: ", s.lessons.map(id => el("a", { href: "#" + id, textContent: titleOf(id) })))),
      finished.map(c => el("td", { className: c.skills[i].passed ? "yes" : "" }, c.skills[i].passed ? [tick(), "Solved"] : "Not yet")))))));
  function save() {
    const notice = el("div", { "aria-live": "polite" }), b = button("Save my results as a file", async () => {
      let report;
      try { report = await api("proof/report"); } catch (error) { return notice.replaceChildren(message("bad", el("p", { textContent: error.message }))); }
      const text = JSON.stringify(report, null, 2), a = el("a", { download: "agentmaster-results.json", href: URL.createObjectURL(new Blob([text], { type: "application/json" })) });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); notice.replaceChildren(el("pre", { className: "printed", tabIndex: 0, textContent: text })); b.disabled = true;
    });
    return [b, notice];
  }

  function sit({ checks, tasks }) {
    const kind = checks.find(c => c.open).kind, spent = id => `check/${kind}/${id}/seconds`, draft = id => `check/${kind}/${id}`;
    let at = Math.max(tasks.findIndex(t => !t.done), 0);
    const head = el("h1", { tabIndex: -1, textContent: NAMES[kind][0] }), chips = el("ol", { className: "task-list", "aria-label": "Tasks" }), area = el("div");
    stop();
    clock = setInterval(() => { if (!document.hidden && !tasks[at].done && area.isConnected) drafts.set(spent(tasks[at].id), String(seconds() + 1)); }, 1000);
    const seconds = () => Number(drafts.get(spent(tasks[at].id)) || 0);
    const drawChips = () => chips.replaceChildren(...tasks.map((t, i) => el("li", {}, el("button", { type: "button", className: t.done ? "done" : "", "aria-current": i === at && "step", "aria-label": `Task ${i + 1}, ${t.name}${t.done ? ", handed in" : ""}`, onclick: () => { at = i; turnTo(); } }, String(i + 1)))));
    /** Draws the chosen task and puts the keyboard at its start. */
    const turnTo = () => { draw(); const title = area.querySelector("h2"); title.tabIndex = -1; title.focus({ preventScroll: true }); };
    function draw() {
      drawChips();
      const t = tasks[at], left = tasks.filter(x => !x.done).length, notice = el("div", { "aria-live": "polite" });
      if (!left) return area.replaceChildren(el("div", { className: "sit-end" }, el("h2", { textContent: "All ten are handed in" }), el("p", { textContent: "Finish the check to see what was right." }), finish("Finish and see my results"), notice));
      if (t.done) return area.replaceChildren(el("div", { className: "sit-end" }, el("h2", { textContent: t.name }), el("p", { textContent: "You handed this in. You will see at the end if it was right." }), next()));
      const first = t.starter.trim() + "\n", box = el("div", { className: "result" });
      const code = createEditor({ doc: drafts.get(draft(t.id)) ?? first, label: "Your answer", onChange: text => drafts.set(draft(t.id), text), onRun: () => run.click() });
      const run = button("Run", async () => { run.disabled = true; try { showResult(box, await api("proof/run", { code: code.value }), code, false); } catch (error) { box.replaceChildren(message("bad", el("p", { textContent: error.message }))); } run.disabled = false; });
      let sure = null;
      const hand = async skipped => {
        if (!skipped && !sure) return notice.replaceChildren(message("", el("p", { textContent: "Say first how sure you are." })));
        gone.disabled = give.disabled = true;
        try { await api("proof/answer", { skill: t.id, code: code.value, sure, skipped, seconds: Math.min(seconds(), 86400) }); t.done = true; drafts.drop(draft(t.id)); drafts.drop(spent(t.id)); const after = tasks.findIndex(x => !x.done); if (after >= 0) at = after; turnTo(); scrollTo(0, 0); }
        catch (error) { notice.replaceChildren(message("bad", el("p", { textContent: error.message }))); gone.disabled = give.disabled = false; }
      };
      const give = button("Hand in", () => hand(false), "main"), gone = button("I cannot do this yet", () => hand(true), "quiet");
      area.replaceChildren(el("div", { className: "bench plain-bench" },
        el("div", { className: "guide" }, el("h2", { textContent: t.name }), prose(t.task),
          el("fieldset", { className: "sure" }, el("legend", { textContent: "How sure are you that it is right?" }), SURE.map(([n, text]) => el("label", {}, el("input", { type: "radio", name: "sure", value: n, onchange: () => { sure = n; } }), text))),
          el("div", { className: "row" }, give, gone), el("p", { className: "soft", textContent: "You can run your code as often as you like, and hand it in once." }), notice),
        el("div", { className: "work" }, el("div", { className: "row tools" }, run), el("div", { className: "code" }, code.dom), box)), el("div", { className: "sit-foot" }, finish("Finish the check now")));
    }
    const next = () => button("Next open task", () => { at = tasks.findIndex(x => !x.done); turnTo(); }, "main");
    function finish(text) {
      const left = tasks.filter(x => !x.done).length;
      const notice = el("div", { "aria-live": "polite" }), b = button(text, async () => {
        if (left && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = `Yes, finish. ${left} open ${left === 1 ? "task counts" : "tasks count"} as not solved`; return; }
        try { await api("proof/finish", {}); await refresh(); await open(); } catch (error) { notice.replaceChildren(message("bad", el("p", { textContent: error.message }))); }
      }, left ? "quiet" : "main");
      return [b, notice];
    }
    main.replaceChildren(el("div", { className: "sitting" }, el("header", {}, head, el("p", { className: "soft", textContent: "No hints and no tutor now. You can close the page and go on later." }), chips), area));
    draw(); head.focus({ preventScroll: true }); scrollTo(0, 0);
  }
  return { open, stop };
}
