// The code editor. Built into web/editor.js so that the course needs no internet.
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { bracketMatching, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, highlightActiveLine, keymap, lineNumbers } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.operatorKeyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword], color: "#b3a5ff" },
  { tag: [t.string, t.special(t.string)], color: "#8ff0de" },
  { tag: [t.number, t.bool, t.null], color: "#ffc97a" },
  { tag: [t.function(t.variableName), t.function(t.definition(t.variableName)), t.function(t.propertyName)], color: "#8ec8ff" },
  { tag: [t.className, t.definition(t.className)], color: "#ffc97a" },
  { tag: t.comment, color: "#8495ab", fontStyle: "italic" },
  { tag: [t.operator, t.punctuation], color: "#a9b8cb" },
  { tag: t.meta, color: "#b3a5ff" },
]);
const setError = StateEffect.define();
const errorLine = StateField.define({
  create: () => Decoration.none,
  update(marks, change) {
    for (const effect of change.effects) if (effect.is(setError)) {
      const n = effect.value;
      return n && n <= change.state.doc.lines
        ? Decoration.set([Decoration.line({ class: "cm-wrong" }).range(change.state.doc.line(n).from)]) : Decoration.none;
    }
    return change.docChanged ? Decoration.none : marks;
  },
  provide: field => EditorView.decorations.from(field),
});

export function createEditor({ doc, label, readOnly = false, onRun, onChange }) {
  const view = new EditorView({
    state: EditorState.create({
      doc,
      extensions: [
        lineNumbers(), EditorView.lineWrapping, python(), syntaxHighlighting(colours), errorLine, indentUnit.of("    "),
        EditorState.tabSize.of(4), EditorView.contentAttributes.of({ "aria-label": label }),
        ...(readOnly
          ? [EditorState.readOnly.of(true), EditorView.editable.of(false), EditorView.contentAttributes.of({ tabindex: "0", role: "textbox", "aria-readonly": "true" })]
          : [history(), drawSelection(), bracketMatching(), indentOnInput(), highlightActiveLine(),
             keymap.of([{ key: "Mod-Enter", run: () => { onRun?.(); return true; } }, indentWithTab, ...defaultKeymap, ...historyKeymap]),
             EditorView.updateListener.of(u => u.docChanged && onChange?.(u.state.doc.toString()))]),
      ],
    }),
  });
  return {
    dom: view.dom,
    get value() { return view.state.doc.toString(); },
    set value(text) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }); },
    markError(line) { view.dispatch({ effects: setError.of(line || 0) }); },
    measure() { view.requestMeasure(); },
  };
}
