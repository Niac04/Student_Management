// Small helpers shared by every screen.
export const $ = (id) => document.getElementById(id);

// Text is always added as text, never as HTML, so records cannot run code.
export function el(tag, props = {}, ...children) {
  const { dataset, attrs, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (dataset) Object.assign(node.dataset, dataset);
  for (const [name, value] of Object.entries(attrs ?? {})) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

let whenLoggedOut = () => {};
export const onLoggedOut = (handler) => { whenLoggedOut = handler; };

export async function api(path, method = "GET", body) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the server. Check that it is still running.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("auth/")) whenLoggedOut();
    throw Object.assign(new Error(data.message ?? "Something went wrong."), { fields: data.errors ?? {} });
  }
  return data;
}

// --- Fields ---
export function field(f, value) {
  const id = `field-${f.name}`;
  let input;
  if (f.options) {
    input = el("select", { id, name: f.name }, ...f.options.map(([v, label]) => el("option", { value: v, textContent: label })));
    input.value = value ?? f.options[0][0];
  } else {
    input = el("input", { id, name: f.name, type: f.type ?? "text", value: value ?? "", autocomplete: f.autocomplete ?? "off" });
    if (f.type === "number") Object.assign(input, { min: 1, max: 120, step: 1 });
  }
  input.setAttribute("aria-describedby", `${id}-problem`);
  const children = [el("label", { htmlFor: id, textContent: f.label + (f.optional ? " (optional)" : "") }), input];
  if (f.suggestions) {
    input.setAttribute("list", `${id}-list`);
    children.push(el("datalist", { id: `${id}-list` }, ...f.suggestions.map((s) => el("option", { value: s }))));
  }
  children.push(el("p", { className: "field-problem", id: `${id}-problem` }));
  return el("div", { className: "field" }, ...children);
}

export function readFields(form, fields) {
  return Object.fromEntries(fields.map((f) => {
    const { value } = form.elements[f.name];
    if (f.type === "number" || f.number) return [f.name, value === "" ? null : Number(value)];
    return [f.name, value];
  }));
}

/** Puts each problem beside its field, and anything else in `summary`. */
export function showErrors(form, fields, summary, err) {
  const problems = err?.fields ?? {};
  let placed = false;
  for (const f of fields) {
    const text = problems[f.name] ?? "";
    placed ||= Boolean(text);
    form.querySelector(`#field-${f.name}-problem`).textContent = text;
    form.elements[f.name].setAttribute("aria-invalid", Boolean(text));
  }
  summary.textContent = err && !placed ? err.message : "";
  form.querySelector('[aria-invalid="true"]')?.focus();
}

// --- The one dialog ---
const dialog = $("dialog");
let submit = null;
let unsaved = () => false;

/**
 * `onSubmit` may throw to keep the dialog open and show the problem.
 * `hasChanges` guards against losing work by pressing Escape or Close.
 */
export function openDialog({ title, body, fields = [], action, danger, close = "Cancel", wide, onSubmit, hasChanges, extra = [] }) {
  $("dialog-title").textContent = title;
  $("dialog-body").replaceChildren(...body);
  $("dialog-problem").textContent = "";
  $("dialog-actions").replaceChildren(
    ...extra,
    el("button", { type: "button", textContent: close, onclick: tryClose }),
    ...(action ? [el("button", { type: "submit", textContent: action, className: danger ? "danger" : "primary" })] : [])
  );
  dialog.classList.toggle("wide", Boolean(wide));
  unsaved = hasChanges ?? (() => false);
  submit = async () => {
    if (!onSubmit) return;
    const button = $("dialog-actions").querySelector("[type=submit]");
    if (button.disabled) return;
    button.disabled = true;
    try {
      showErrors($("dialog-form"), fields, $("dialog-problem"), null);
      const keepOpen = await onSubmit($("dialog-form"));
      if (!keepOpen) dialog.close();
    } catch (err) {
      showErrors($("dialog-form"), fields, $("dialog-problem"), err);
    } finally {
      button.disabled = false;
    }
  };
  if (!dialog.open) dialog.showModal();
}

export const closeDialog = () => { if (dialog.open) dialog.close(); };

function tryClose() {
  if (!unsaved() || confirm("Close without saving your changes?")) dialog.close();
}
dialog.addEventListener("cancel", (e) => { e.preventDefault(); tryClose(); });
dialog.addEventListener("close", () => { if (!dialog.open) $("dialog-body").replaceChildren(); });
$("dialog-form").addEventListener("submit", (e) => { e.preventDefault(); submit?.(); });
