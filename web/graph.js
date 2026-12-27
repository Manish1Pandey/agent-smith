// Draws a graph and plays back what really happened in it.
import { calm, el, icon, svg } from "./dom.js";

const HIGH = 42, GAP = 86, SPACE = 34;
const START = "__start__", END = "__end__";
const HANDLER = "__error_handler__";
const title = n => ({ [START]: "START", [END]: "END" })[n] || (n.startsWith(HANDLER) ? `if ${n.slice(HANDLER.length)} fails` : n);
/** Ready-made guards have long names such as PIIMiddleware[email].before_model. Two short lines read better. */
const lines2 = n => { const m = title(n).match(/^(.+?)Middleware(.*)\.(\w+)$/); return m ? [m[1] + m[2], m[3]] : [title(n)]; };
const width = n => Math.max(92, Math.max(...lines2(n).map(t => t.length)) * 8.6 + 34);
/** LangGraph draws an error handler without a line to its step, so add the line. */
const complete = g => ({ nodes: g.nodes, edges: [...g.edges, ...g.nodes.filter(n => n.startsWith(HANDLER) && !g.edges.some(e => e.to === n)).map(n => ({ from: n.slice(HANDLER.length), to: n, conditional: true }))] });

/** Rows from START downwards. Edges that lead back up do not count, so loops stay readable. */
function arrange({ nodes, edges }) {
  const out = Object.fromEntries(nodes.map(n => [n, edges.filter(e => e.from === n && e.to !== n).map(e => e.to)]));
  const back = new Set(), seen = {}, order = [];
  const visit = n => {
    seen[n] = 1;
    for (const m of out[n]) seen[m] === 1 ? back.add(n + "\n" + m) : seen[m] || visit(m);
    seen[n] = 2; order.unshift(n);
  };
  [START, ...nodes].forEach(n => nodes.includes(n) && !seen[n] && visit(n));
  const row = Object.fromEntries(nodes.map(n => [n, 0]));
  for (const n of order) for (const m of out[n]) if (!back.has(n + "\n" + m)) row[m] = Math.max(row[m], row[n] + 1);
  if (nodes.includes(END)) row[END] = Math.max(1, ...nodes.filter(n => n !== END).map(n => row[n] + 1));
  const rows = [];
  for (const n of nodes) (rows[row[n]] ||= []).push(n);
  const place = {};
  rows.forEach((names, y) => {
    const pull = n => { const from = edges.filter(e => e.to === n && place[e.from]).map(e => place[e.from].x); return from.length ? from.reduce((a, b) => a + b) / from.length : 0; };
    names.sort((a, b) => pull(a) - pull(b));
    let x = -(names.reduce((sum, n) => sum + width(n), 0) + SPACE * (names.length - 1)) / 2;
    for (const n of names) { place[n] = { x: x + width(n) / 2, y: y * GAP, w: width(n), row: y }; x += width(n) + SPACE; }
  });
  return place;
}

export function drawGraph(graph) {
  const place = arrange(graph), all = Object.values(place), edges = {}, nodes = {};
  let left = Math.min(...all.map(p => p.x - p.w / 2)), right = Math.max(...all.map(p => p.x + p.w / 2));
  const lines = svg("g"), boxes = svg("g"), sides = [];
  const draw = (e, d, tip) => {
    const kind = e.conditional ? " if" : "", lit = svg("path", { class: "g-lit", d, pathLength: 1 }), head = svg("path", { class: "g-tip" + kind, d: tip });
    lines.append(svg("path", { class: "g-edge" + kind, d }), lit, head);
    edges[e.from + "\n" + e.to] = { lit, head };
  };
  for (const e of graph.edges) {
    const a = place[e.from], b = place[e.to];
    if (!a || !b) continue;
    if (e.from === e.to) {
      const x = a.x + a.w / 2;
      draw(e, `M${x} ${a.y - 10}c34 -14 34 34 8 20`, `M${x + 9} ${a.y + 5}v10l-9 -4z`); right = Math.max(right, x + 34);
    } else if (b.row === a.row + 1) {
      const shift = graph.edges.some(o => o.from === e.to && o.to === e.from) ? -14 : 0, y1 = a.y + HIGH / 2, y2 = b.y - HIGH / 2 - 8;
      draw(e, `M${a.x + shift} ${y1}C${a.x + shift} ${y1 + 22} ${b.x + shift} ${y2 - 22} ${b.x + shift} ${y2}`, `M${b.x + shift - 5} ${y2}h10l-5 8z`);
    } else {
      const beside = all.filter(p => p.row === a.row && p !== a);
      const side = beside.some(p => p.x > a.x) && !beside.some(p => p.x < a.x) ? -1 : beside.length ? 1 : b.row > a.row ? -1 : 1;
      sides.push({ e, a, b, side, top: Math.min(a.row, b.row), low: Math.max(a.row, b.row) });
    }
  }
  // Short lines run inside, longer ones outside them, so two lines never share a lane.
  sides.sort((p, q) => (p.low - p.top) - (q.low - q.top));
  sides.forEach((s, i) => {
    const reach = [...all.filter(p => p.row >= s.top && p.row <= s.low).map(p => s.side * p.x + p.w / 2 + 8),
      ...sides.slice(0, i).filter(o => o.side === s.side && o.top <= s.low && o.low >= s.top).map(o => o.reach)];
    s.reach = Math.max(...reach) + 17;
  });
  // At one box, lines going up sit above lines going down. That order keeps them from crossing.
  const port = (box, s) => {
    const here = sides.filter(o => o.side === s.side && (o.a === box || o.b === box)), up = o => (o.a === box ? o.b : o.a).row < box.row;
    here.sort((p, q) => up(q) - up(p) || (up(p) ? p.reach - q.reach : q.reach - p.reach));
    return box.y + (here.indexOf(s) - (here.length - 1) / 2) * Math.min(11, 30 / here.length);
  };
  for (const s of sides) {
    const { a, b, side } = s, far = side * s.reach, x1 = a.x + side * a.w / 2, x2 = b.x + side * (b.w / 2 + 8), y1 = port(a, s), y2 = port(b, s);
    const v = Math.sign(y2 - y1) || 1, r = Math.min(12, Math.abs(y2 - y1) / 2);
    draw(s.e, `M${x1} ${y1}H${far - side * r}Q${far} ${y1} ${far} ${y1 + v * r}V${y2 - v * r}Q${far} ${y2} ${far - side * r} ${y2}H${x2}`, `M${x2} ${y2 - 5}v10l${-side * 8} -5z`);
    left = Math.min(left, far); right = Math.max(right, far);
  }
  for (const n of graph.nodes) {
    const p = place[n], box = { x: p.x - p.w / 2, y: p.y - HIGH / 2, width: p.w, height: HIGH, rx: n === START || n === END ? HIGH / 2 : 11 };
    const count = svg("text", { class: "g-count", x: p.x - p.w / 2 - 5, y: p.y - 12, "text-anchor": "end" });
    const names = lines2(n), name = svg("g", {}, ...names.map((t, i) => svg("text", { class: names[1] ? "two" : "", x: p.x, y: p.y + (names[1] ? i * 16 - 3 : 5) }, t)));
    const group = svg("g", { class: "g-node" + (n === START || n === END ? " end" : "") }, svg("rect", { ...box, class: "halo" }), svg("rect", box), name, count);
    boxes.append(group); nodes[n] = { group, count };
  }
  left -= 26; right += 26;
  const top = -HIGH / 2 - 8, high = Math.max(...all.map(p => p.y)) + HIGH + 16, wide = Math.max(right - left, 300);
  const picture = svg("svg", { viewBox: `${(left + right - wide) / 2} ${top} ${wide} ${high}`, role: "img",
    "aria-label": "Your graph: " + graph.edges.map(e => `${title(e.from)} to ${title(e.to)}${e.conditional ? " sometimes" : ""}`).join(", ") }, lines, boxes);
  picture.style.maxWidth = wide * 1.12 + "px";
  return { picture, nodes, edges, big: wide > 310 || high > 600 };
}

/** Turns recorded steps into moments: one for each round, and one where a run ends. */
function moments(graph, steps, runs) {
  const mine = {};
  for (const s of steps) if (s.node !== START) (mine[s.run] ||= []).push(s); // a choice at START is not a step
  const list = [], known = Object.values(mine).filter(run => run.every(s => graph.nodes.includes(s.node)));
  known.forEach((run, number) => {
    const rounds = [];
    for (const s of run) (rounds.find(r => r[0].step === s.step) || rounds[rounds.push([]) - 1]).push(s);
    const resumed = !!runs[run[0].run]?.resumed;
    rounds.forEach((r, i) => list.push({ run: number, round: i, steps: r, total: rounds.length, resumed }));
    const last = rounds.at(-1), end = runs[run[0].run], pause = end?.paused;
    if (pause) list.push({ run: number, round: rounds.length, steps: [], pause, finished: end.result || {}, total: rounds.length, resumed });
    else if (last.every(s => !s.paused && !s.error && s.returned !== null) && last.some(s => graph.edges.some(e => e.from === s.node && e.to === END)))
      list.push({ run: number, round: rounds.length, steps: [], finished: end?.result || {}, total: rounds.length, resumed });
  });
  return { list, count: known.length };
}

const table = (state, fresh = {}) => el("dl", {}, Object.entries(state).map(([k, v]) =>
  el("div", { className: k in fresh ? "new" : "" }, el("dt", { textContent: k }), el("dd", { textContent: v }))));

export function player(graph, steps = [], runs = []) {
  graph = complete(graph);
  const { picture, nodes, edges, big } = drawGraph(graph), { list, count } = moments(graph, steps, runs);
  const canvas = el("div", { className: "canvas" }, picture);
  const legend = graph.edges.some(e => e.conditional) && el("p", { className: "key" }, el("span", { textContent: "always" }), el("span", { className: "if", textContent: "only sometimes" }));
  if (!list.length) return el("div", { className: "player" }, canvas, legend);

  let at = -1, timer = null, beat = 0;
  const state = el("div", { className: "state", tabIndex: 0, role: "region", "aria-label": "State at this step" });
  const slider = el("input", { type: "range", min: 0, max: list.length - 1, value: 0, "aria-label": "Step", oninput: () => { stop(); show(+slider.value); } });
  const where = el("output");
  const back = el("button", { type: "button", "aria-label": "One step back", onclick: () => { stop(); show(at - 1); } }, icon("M11 3v10L4 8z"));
  const ahead = el("button", { type: "button", "aria-label": "One step on", onclick: () => { stop(); show(at + 1, true); } }, icon("M5 3v10l7-5z"));
  const play = el("button", { type: "button", className: "play", onclick: () => timer ? stop() : start(at >= list.length - 1 ? 0 : at + 1) });
  const face = () => { play.setAttribute("aria-label", timer ? "Pause" : "Play"); play.replaceChildren(icon(timer ? "M4 3h3v10H4zM9 3h3v10H9z" : "M4 2.500v11l9-5.500z")); };
  const stop = () => { clearTimeout(timer); timer = null; face(); };
  const pace = Math.max(450, Math.min(1500, 26000 / list.length));
  const next = () => { if (!root.isConnected) return stop(); show(at + 1, true); at < list.length - 1 ? timer = setTimeout(next, pace) : stop(); };
  const start = from => { stop(); show(from, true); if (from < list.length - 1) timer = setTimeout(next, pace); face(); };

  function show(i, moving = false) {
    at = Math.max(0, Math.min(list.length - 1, i));
    const now = list[at], past = list.slice(0, at).filter(m => m.run === now.run), turn = ++beat;
    for (const n of Object.values(nodes)) { n.group.classList.remove("live", "been", "wait", "fail"); n.count.textContent = ""; }
    for (const e of Object.values(edges)) { e.lit.classList.remove("on", "move"); e.head.classList.remove("on"); }
    const light = (from, to, slow) => {
      const e = edges[from + "\n" + to];
      if (!e) return;
      if (slow) { e.lit.getBoundingClientRect(); e.lit.classList.add("move"); }
      e.lit.classList.add("on"); e.head.classList.add("on"); nodes[from].group.classList.add("been");
    };
    const visits = {};
    let before = now.resumed ? [] : [START];
    [...past, now].forEach((m, k, every) => {
      const names = m.steps.length ? [...new Set(m.steps.map(s => s.node))] : m.pause ? m.pause.nodes.filter(n => nodes[n]) : [END], newest = k === every.length - 1;
      for (const to of names) for (const from of before) {
        const said = m.steps.length || from !== END ? list.find(x => x.run === m.run && x.round === m.round - 1)?.steps.find(s => s.node === from)?.goto : null;
        if (!said?.length || said.includes(to) || edges[from + "\n" + to]) light(from, to, newest && moving);
      }
      for (const s of m.steps) visits[s.node] = (visits[s.node] || 0) + 1;
      if (!newest) names.forEach(n => nodes[n].group.classList.add("been"));
      before = names;
    });
    const arrive = () => {
      if (turn !== beat) return;
      if (now.pause) now.pause.nodes.forEach(n => nodes[n]?.group.classList.add("wait"));
      else if (!now.steps.length) nodes[END].group.classList.add("live");
      for (const s of now.steps) nodes[s.node].group.classList.add(s.paused ? "wait" : s.error ? "fail" : "live");
      for (const [n, times] of Object.entries(visits)) if (times > 1) nodes[n].count.textContent = "×" + times;
    };
    moving && !calm() ? setTimeout(arrive, 260) : arrive();
    describe(now);
    slider.value = at; back.disabled = at === 0; ahead.disabled = at === list.length - 1;
    where.textContent = (count > 1 ? `run ${now.run + 1} of ${count}${now.resumed ? " (continued)" : ""}, ` : "") + (now.steps.length ? `step ${now.round + 1} of ${now.total}` : now.pause ? "paused" : "end");
    slider.setAttribute("aria-valuetext", where.textContent + ": " + (now.steps.map(s => s.node).join(" and ") || (now.pause ? "paused" : "finished")));
  }
  function describe(now) {
    state.scrollTop = 0;
    if (now.pause) return state.replaceChildren(el("h3", { textContent: `Paused ${now.pause.when} ${now.pause.nodes.map(title).join(" and ")}` }), el("p", { className: "soft", textContent: "The run waits here until it is continued. The state so far" }), table(now.finished));
    if (!now.steps.length) return state.replaceChildren(el("h3", { textContent: "Finished" }), el("p", { className: "soft", textContent: "The state at the end" }), table(now.finished));
    state.replaceChildren(...(now.steps.length > 1 ? [el("p", { className: "soft", textContent: now.steps.some(s => s.error) && new Set(now.steps.map(s => s.node)).size === 1 ? `It was tried ${now.steps.length} times.` : `${now.steps.length} steps ran in the same round.` })] : []),
      ...now.steps.flatMap(s => {
        const wrote = s.wrote || {}, empty = !Object.keys(wrote).length;
        const news = s.paused ? el("p", { className: "soft", textContent: "It paused here and waits for an answer." })
          : s.error ? el("p", { className: "soft", textContent: `It stopped here with ${s.error}.` })
          : empty && s.returned && s.returned !== "None" && !s.goto?.length ? el("dl", {}, el("div", { className: "new" }, el("dd", { textContent: s.returned })))
          : empty ? el("p", { className: "soft", textContent: s.goto?.length ? "Nothing new" : "Nothing" }) : table(wrote, wrote);
        return [el("h3", { textContent: title(s.node) }), el("p", { className: "soft", textContent: s.paused || s.error ? "What happened" : "It returned" }), news,
          s.goto?.length ? el("p", { className: "soft", textContent: "and chose: " + s.goto.map(title).join(", ") }) : null,
          el("p", { className: "soft", textContent: "It received" }), s.received ? table(s.received) : el("dl", {}, el("dd", { textContent: s.before }))].filter(Boolean);
      }));
  }
  const root = el("div", { className: "player" + (big ? " big" : "") }, el("div", { className: "inner" }, el("div", { className: "controls" }, back, play, ahead, slider, where), el("div", { className: "stage" }, canvas, state), legend));
  face(); show(0);
  if (!calm() && list.length > 1) requestAnimationFrame(() => start(0));
  return root;
}
