const $ = (id) => document.getElementById(id);
const PAGE_SIZE = 20;

const KINDS = {
  students: {
    one: "student",
    searchHint: "Name, matric number, department or email",
    fields: [
      { name: "name", label: "Name", autocomplete: "off" },
      { name: "matricNumber", label: "Matric number", note: " (optional)" },
      { name: "age", label: "Age", type: "number" },
      { name: "department", label: "Department", list: "departments" },
      { name: "email", label: "Email", type: "email" },
    ],
    title: (r) => r.name,
    linkLabel: "Courses",
  },
  courses: {
    one: "course",
    searchHint: "Title, code or instructor",
    fields: [
      { name: "title", label: "Title" },
      { name: "code", label: "Code" },
      { name: "instructor", label: "Instructor" },
    ],
    title: (r) => r.title,
    linkLabel: "Students",
  },
};

const state = { kind: "students", page: 1, total: 0, request: 0 };

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children); // text is always added as text, never as HTML
  return node;
}

// --- Talking to the API ---
function readKey() {
  try { return sessionStorage.getItem("apiKey") ?? ""; } catch { return ""; }
}
let apiKey = readKey();
let unlocking = null;

// Asks for the key once, however many requests are waiting for it.
function askForKey(message) {
  unlocking ??= new Promise((resolve) => {
    $("key-problem").textContent = message;
    $("key").showModal();
    $("key-form").onsubmit = (e) => {
      e.preventDefault();
      apiKey = $("key-input").value;
      try { sessionStorage.setItem("apiKey", apiKey); } catch { /* kept in memory only */ }
      $("key-input").value = "";
      $("key").close();
      unlocking = null;
      resolve();
    };
  });
  return unlocking;
}
$("key").addEventListener("cancel", (e) => e.preventDefault());

async function api(path, method = "GET", body) {
  const usedKey = apiKey;
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: { ...(body && { "Content-Type": "application/json" }), ...(usedKey && { "x-api-key": usedKey }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the server. Check that it is still running.");
  }
  if (res.status === 401) {
    if (usedKey === apiKey) await askForKey(usedKey ? "That key did not work. Try again." : "");
    return api(path, method, body);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message ?? "Something went wrong."), { fields: data.errors ?? {} });
  return data;
}

// --- The list ---
function showProblem(message) {
  $("problem").textContent = message;
  $("problem").hidden = !message;
}

async function load() {
  const kind = KINDS[state.kind];
  const request = ++state.request;
  const query = new URLSearchParams({ page: state.page, limit: PAGE_SIZE });
  const search = $("search").value.trim();
  const department = state.kind === "students" ? $("department").value : "";
  if (search) query.set("search", search);
  if (department) query.set("department", department);

  let result;
  try {
    result = await api(`${state.kind}?${query}`);
  } catch (err) {
    if (request === state.request) showProblem(err.message);
    return;
  }
  if (request !== state.request) return; // a newer search has already started
  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));
  if (state.page > pages) { state.page = pages; return load(); }

  showProblem("");
  state.total = result.total;
  $("count").textContent = `${result.total} ${kind.one}${result.total === 1 ? "" : "s"}${search || department ? " found" : ""}`;
  $("head").replaceChildren(...kind.fields.map((f) => el("th", { scope: "col", textContent: f.label })), el("th", { scope: "col", ariaLabel: "Actions" }));
  $("rows").replaceChildren(...result.data.map(row));
  $("empty").hidden = result.total > 0;
  $("empty").textContent = search || department
    ? `No ${state.kind} match. Try a shorter search or another department.`
    : `No ${state.kind} yet. Press "Add ${kind.one}" to create the first one.`;
  $("pager").hidden = pages === 1;
  $("page").textContent = `Page ${state.page} of ${pages}`;
  $("prev").disabled = state.page === 1;
  $("next").disabled = state.page === pages;
}

function row(record) {
  const kind = KINDS[state.kind];
  const title = kind.title(record);
  const action = (text, onclick) => el("button", { type: "button", textContent: text, ariaLabel: `${text}: ${title}`, onclick });
  const cells = kind.fields.map((f, i) => {
    const cell = el("td", { textContent: record[f.name] ?? "None" });
    if (i) cell.dataset.label = f.label;
    return cell;
  });
  return el("tr", {}, ...cells, el("td", {}, el("div", { className: "row-actions" },
    action(kind.linkLabel, () => openLinks(record)),
    action("Edit", () => openEdit(record)),
    action("Delete", () => openConfirm(record)))));
}

// Department choices come from the records themselves.
async function loadDepartments() {
  const { data } = await api("students");
  const names = [...new Set(data.map((s) => s.department))].sort((a, b) => a.localeCompare(b));
  const chosen = $("department").value;
  $("department").replaceChildren(el("option", { value: "", textContent: "All departments" }), ...names.map((n) => el("option", { value: n, textContent: n })));
  $("department").value = names.includes(chosen) ? chosen : "";
  return names;
}

async function refresh() {
  try { await loadDepartments(); } catch { /* load() reports the problem */ }
  await load();
}

function showKind(name) {
  state.kind = name;
  state.page = 1;
  document.querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-pressed", t.dataset.kind === name));
  $("search").value = "";
  $("search").placeholder = KINDS[name].searchHint;
  $("department-wrap").hidden = name !== "students";
  $("add").textContent = `Add ${KINDS[name].one}`;
  refresh();
}

// --- Add and edit ---
function openEdit(record) {
  const kind = KINDS[state.kind];
  $("edit-title").textContent = record ? `Edit ${kind.title(record)}` : `Add ${kind.one}`;
  $("edit-problem").textContent = "";
  $("fields").replaceChildren(...kind.fields.map((f) => {
    const input = el("input", { name: f.name, type: f.type ?? "text", value: record?.[f.name] ?? "", autocomplete: "off" });
    input.setAttribute("aria-describedby", `${f.name}-problem`);
    if (f.type === "number") Object.assign(input, { min: 1, max: 120, step: 1 });
    if (f.list) input.setAttribute("list", f.list);
    return el("label", {}, el("span", { textContent: f.label + (f.note ?? "") }), input, el("p", { className: "field-problem", id: `${f.name}-problem` }));
  }));
  if (state.kind === "students") {
    const names = [...$("department").options].map((o) => o.value).filter(Boolean);
    $("fields").append(el("datalist", { id: "departments" }, ...names.map((value) => el("option", { value }))));
  }

  $("edit-form").onsubmit = async (e) => {
    e.preventDefault();
    const save = $("edit-form").querySelector("[type=submit]");
    if (save.disabled) return;
    const body = {};
    for (const f of kind.fields) {
      const value = $("edit-form").elements[f.name].value;
      body[f.name] = f.type === "number" ? (value === "" ? null : Number(value)) : value;
    }
    save.disabled = true;
    try {
      await api(record ? `${state.kind}/${record.id}` : state.kind, record ? "PUT" : "POST", body);
      $("edit").close();
      await refresh();
    } catch (err) {
      const problems = err.fields ?? {};
      for (const f of kind.fields) {
        $(`${f.name}-problem`).textContent = problems[f.name] ?? "";
        $("edit-form").elements[f.name].setAttribute("aria-invalid", Boolean(problems[f.name]));
      }
      $("edit-problem").textContent = Object.keys(problems).length ? "" : err.message;
      $("edit-form").querySelector('[aria-invalid="true"]')?.focus();
    } finally {
      save.disabled = false;
    }
  };
  $("edit").showModal();
}

// --- Who is on which course ---
async function openLinks(record) {
  const fromStudent = state.kind === "students";
  const other = fromStudent ? "courses" : "students";
  $("links-title").textContent = fromStudent ? `Courses for ${record.name}` : `Students on ${record.title}`;
  $("links-hint").textContent = "Tick to add, untick to remove. Changes save straight away.";
  $("links-problem").textContent = "";
  $("links-list").replaceChildren(el("p", { textContent: "Loading" }));
  $("links").showModal();
  try {
    const [all, current] = await Promise.all([api(other), api(`${state.kind}/${record.id}/${other}`)]);
    const joined = new Set(current.data.map((r) => r.id));
    $("links-list").replaceChildren(...all.data.map((item) => {
      const box = el("input", { type: "checkbox", checked: joined.has(item.id) });
      box.onchange = async () => {
        box.disabled = true;
        $("links-problem").textContent = "";
        const [course, student] = fromStudent ? [item, record] : [record, item];
        try {
          await api(`courses/${course.id}/enroll/${student.id}`, box.checked ? "POST" : "DELETE");
        } catch (err) {
          box.checked = !box.checked;
          $("links-problem").textContent = err.message;
        }
        box.disabled = false;
        box.focus();
      };
      return el("label", {}, box, el("span", { textContent: fromStudent ? `${item.code}: ${item.title}` : `${item.name}, ${item.department}` }));
    }));
    if (!all.data.length) $("links-list").replaceChildren(el("p", { textContent: `There are no ${other} yet. Add one first.` }));
  } catch (err) {
    $("links-list").replaceChildren();
    $("links-problem").textContent = err.message;
  }
}

// --- Delete ---
function openConfirm(record) {
  const kind = KINDS[state.kind];
  $("confirm-title").textContent = `Delete ${kind.title(record)}?`;
  $("confirm-text").textContent = `This removes the ${kind.one} and every course link for good. It cannot be undone.`;
  $("confirm-problem").textContent = "";
  $("confirm-yes").onclick = async () => {
    $("confirm-yes").disabled = true;
    try {
      await api(`${state.kind}/${record.id}`, "DELETE");
      $("confirm").close();
      await refresh();
    } catch (err) {
      $("confirm-problem").textContent = err.message;
    }
    $("confirm-yes").disabled = false;
  };
  $("confirm").showModal();
}

// --- Wiring ---
document.querySelectorAll("[data-close]").forEach((b) => { b.onclick = () => b.closest("dialog").close(); });
document.querySelectorAll(".tab").forEach((t) => { t.onclick = () => showKind(t.dataset.kind); });
$("add").onclick = () => openEdit();
$("prev").onclick = () => { state.page--; load(); };
$("next").onclick = () => { state.page++; load(); };
$("department").onchange = () => { state.page = 1; load(); };
let typing;
$("search").oninput = () => {
  clearTimeout(typing);
  typing = setTimeout(() => { state.page = 1; load(); }, 250);
};

showKind("students");
