// The tutor panel beside a lesson. It never blocks the lesson: the code stays usable while it is open.
import { el, icon, prose } from "./dom.js";

const ASK = {
  read: ["Explain this in simpler words", "Give me another example"], guess: ["What should I look at first?"], run: ["What does each line do?", "What can I change here?"],
  break: ["What does this error mean?", "Which line should I look at?"], build: ["Why does my code not work?", "Explain the task in other words", "What is my next step?"],
  real: ["Why does the model answer like this?", "What should I improve first?"], remember: ["Explain this lesson in short"],
};
/** Text with code blocks. Everything is set as text, so a reply can never put its own HTML into the page. */
const written = text => text.split(/(```[\s\S]*?(?:```|$))/).filter(part => part.trim()).flatMap(part => part.startsWith("```")
  ? el("pre", { className: "printed", tabIndex: 0, textContent: part.replace(/^```\w*\n?|\n?```$/g, "") })
  : part.trim().split(/\n/).filter(line => line.trim()).flatMap(line => prose(line.replace(/\*\*/g, ""))));

export function createTutor({ api, now }) {
  const talks = new Map();
  let waiting = null;   // the lesson whose question the tutor is answering
  const log = el("div", { className: "talk", role: "log", "aria-live": "polite", tabIndex: 0, "aria-label": "Your talk with the tutor" });
  const chips = el("div", { className: "chips" });
  const box = el("textarea", { id: "tutor-text", rows: 2, maxLength: 1500, placeholder: "Ask about this lesson or your code" });
  const send = el("button", { type: "submit", className: "btn main", textContent: "Ask" });
  const form = el("form", { onsubmit: event => { event.preventDefault(); ask(box.value); } }, el("label", { className: "vh", htmlFor: "tutor-text", textContent: "Your question" }), box, send);
  const close = el("button", { type: "button", className: "close", "aria-label": "Close the tutor", onclick: () => show(false) }, icon("M4 4l8 8M12 4l-8 8"));
  const person = el("button", { type: "button", className: "text-button", textContent: "Ask a person instead", onclick: () => toPerson() });
  const dom = el("aside", { className: "tutor", id: "tutor", "aria-label": "Tutor", hidden: true }, el("header", {}, el("h2", { textContent: "Tutor" }), close), log,
    el("div", { className: "ask" }, chips, form, el("p", { className: "small" }, "It runs on this computer and can be wrong. Run the code to be sure. ", person)));
  const opener = el("button", { type: "button", className: "btn ask-tutor", "aria-expanded": "false", "aria-controls": "tutor", textContent: "Ask the tutor", onclick: () => show(dom.hidden) });
  dom.addEventListener("keydown", event => { if (event.key === "Escape") { event.stopPropagation(); show(false); } });
  box.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit(); } });

  let ready = "";   // the lesson and code that the tutor already studies
  /** Lets the tutor study the code before the question comes. When this fails, the question itself still works. */
  function prepare() {
    const at = now();
    if (!at) return;   // the next lesson is still loading
    const { id, step, code } = at, mark = [id, step, code].join("\n");
    if (waiting || mark === ready) return;
    ready = mark; api(`lessons/${id}/tutor/ready`, { step, code }).catch(() => { ready = ""; });
  }
  box.addEventListener("input", prepare);

  const talk = () => { const { id } = now(); if (!talks.has(id)) talks.set(id, []); return talks.get(id); };
  /** Each message keeps its elements: what was typed in one stays, and a screen reader hears only what is new. */
  const bubble = m => m.dom ||= el("div", { className: "said " + m.who }, el("span", { className: "vh", textContent: m.who === "human" ? "You: " : "Tutor: " }), m.nodes ? m.nodes() : m.who === "human" ? el("p", { textContent: m.text }) : written(m.text));
  function draw() {
    const said = talk();
    const parts = [...(said.length ? said.map(bubble) : [el("p", { className: "soft", textContent: "I can see this lesson, your code and what happened when it ran. I explain and give hints. I do not write the finished answer, because you learn it by writing it." })]),
      ...(waiting ? [el("p", { className: "said ai thinking", textContent: waiting.id === now().id ? (said.at(-1)?.who === "human" ? "Reading your code and thinking…" : "Still looking at your code…") : `The tutor is still answering in the lesson “${waiting.title}”.` })] : [])];
    for (const old of [...log.children]) if (!parts.includes(old)) old.remove();   // first, so that a bubble the learner types in never moves
    parts.forEach((part, n) => { if (log.children[n] !== part) log.insertBefore(part, log.children[n] ?? null); });
    chips.replaceChildren(...ASK[now().step].map(text => el("button", { type: "button", disabled: !!waiting, textContent: text, onclick: () => ask(text) })));
    send.disabled = !!waiting;
    log.scrollTop = log.scrollHeight;
  }
  async function ask(text) {
    if (waiting || !text.trim()) return;
    const said = talk(), { id, title, step, code } = now();
    const before = said.filter(m => m.text).slice(-6).map(({ who, text }) => ({ who, text: text.slice(0, 6000) }));
    said.push({ who: "human", text: text.trim() }); box.value = ""; waiting = { id, title }; draw();
    const question = { text: text.trim(), step, code, before };
    try {
      const first = await api(`lessons/${id}/tutor`, question), reply = { who: "ai", text: first.answer };
      said.push(reply);
      if (first.more) {   // what is certain stands there already, and the whole answer takes its place
        if (now()) draw();
        const whole = await api(`lessons/${id}/tutor`, { ...question, rest: true }).then(got => got.answer, () => first.otherwise);
        said[said.indexOf(reply)] = { who: "ai", text: whole };
      }
    } catch (error) { said.push({ who: "ai bad", nodes: () => el("p", { textContent: error.message }) }); }
    waiting = null;
    if (now()) draw();
  }
  function toPerson() {
    const { title, step, code } = now(), last = talk().findLast(m => m.who === "human")?.text;
    const text = `I am learning with a course and I am stuck.\n\nLesson: ${title}\nMy question: ${last || "(write your question here)"}\n${code && ["run", "break", "build", "real"].includes(step) ? "\nMy code:\n```python\n" + code.trim() + "\n```\n" : ""}\nWhat I expected:\nWhat happened instead:\n`;
    talk().push({ who: "ai", nodes: () => {
      const area = el("textarea", { className: "post", rows: 9, value: text, "aria-label": "Your question for the forum" });
      const copy = el("button", { type: "button", className: "btn", textContent: "Copy", onclick: async () => { area.select(); try { await navigator.clipboard.writeText(area.value); copy.textContent = "Copied"; } catch { copy.textContent = "Press ⌘C to copy"; } } });
      return [el("p", { textContent: "Real people answer in the LangChain forum. Fill in the last two lines, copy the text and post it there. Take out anything private first." }), area,
        el("div", { className: "row" }, copy, el("a", { className: "btn quiet", href: "https://forum.langchain.com/", target: "_blank", rel: "noopener noreferrer", textContent: "Open the forum" }))];
    } });
    draw();
  }
  function show(on) {
    dom.hidden = !on; opener.setAttribute("aria-expanded", String(on)); document.body.classList.toggle("tutoring", on);
    if (on) { draw(); box.focus(); prepare(); } else if (opener.isConnected) opener.focus();
  }
  return { dom, opener, draw: () => { if (!dom.hidden) draw(); }, leave: () => { dom.hidden = true; opener.setAttribute("aria-expanded", "false"); document.body.classList.remove("tutoring"); } };
}
