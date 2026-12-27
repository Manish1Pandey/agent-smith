// The page Models: a model for each kind of job, what is on this computer and what fits it.
import { el, prose, tick } from "./dom.js";

export async function openModels({ api, main, still }) {
  const { memory, running, jobs, cloud } = await api("models");
  if (!still()) return;
  const size = gb => gb < 1 ? `${Math.round(gb * 1000)} MB` : `${gb} GB`;
  const copy = name => {
    const b = el("button", { type: "button", className: "get", "aria-label": `Copy the command that downloads ${name}`, onclick: async () => { try { await navigator.clipboard.writeText("ollama pull " + name); b.textContent = "Copied"; } catch { b.textContent = "ollama pull " + name; } setTimeout(() => b.textContent = "Copy command", 2500); } }, "Copy command");
    return b;
  };
  const row = m => el("li", { className: m.fits ? "" : "too-big" }, el("div", {}, el("code", { textContent: m.name }), el("span", { className: "soft", textContent: size(m.gb) })),
    el("p", { textContent: m.tested || (m.fits ? "Not tested by this course yet." : "Not tested by this course.") }),
    m.installed ? el("span", { className: "have" }, tick(), "On this computer") : m.fits ? copy(m.name) : el("span", { className: "soft", textContent: `Too big for ${memory} GB of memory` }));
  main.replaceChildren(el("div", { className: "wide-page" }, el("h1", { tabIndex: -1, textContent: "A model for each job" }),
    el("p", { className: "lead", textContent: `No single model is best at everything. This computer has ${memory} GB of memory, and the list says what fits. The lessons use qwen3:8b unless they say another name.` }),
    !running && el("div", { className: "msg" }, el("p", { textContent: "Ollama does not answer, so the page cannot see which models you have. Open the Ollama app and reload." })),
    el("ul", { className: "jobs" }, jobs.map(j => el("li", {}, el("h2", { textContent: j.name }), el("p", { className: "soft", textContent: j.what }), el("ul", { className: "models" }, j.local.map(row)),
      j.cloud && el("p", { className: "larger" }, "Larger, in the cloud: ", el("code", { textContent: j.cloud }))))),
    el("h2", { textContent: "To download a model" }), el("p", { textContent: "Copy the command, paste it into Terminal and press Enter. When it is done, reload this page." }),
    el("h2", { textContent: "Before you use a cloud model" }), prose(cloud.warn), prose(cloud.how)));
  main.querySelector("h1").focus({ preventScroll: true }); scrollTo(0, 0);
}
