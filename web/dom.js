// Small helpers for building the page. Text is always set as text, never as HTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== "list") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat(Infinity).filter(c => c != null && c !== false));
  return node;
}
export function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const icon = (d, box = "0 0 16 16") => svg("svg", { viewBox: box, "aria-hidden": "true" }, svg("path", { d }));
export const tick = () => el("span", { className: "mark", "aria-hidden": "true" }, icon("M3 8.500l3.200 3.200L13 5"));
export function prose(text) {
  return text.trim().split(/\n\s*\n/).map(block => el("p", {}, block.split(/(`[^`]+`)/).map(part =>
    part.startsWith("`") && part.length > 2 ? el("code", { textContent: part.slice(1, -1) }) : part.replace(/\n/g, " "))));
}
