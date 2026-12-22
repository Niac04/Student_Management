import { $, api, closeDialog, el, field, onLoggedOut, openDialog, readFields, showErrors } from "./ui.js";
import { openAttendance, openPlaces, openReport, openScores } from "./registers.js";

const PAGE_SIZE = 20;
let user = null;
let school = null;
let departments = [];
const isAdmin = () => user?.role === "admin";
const mayRun = (course) => isAdmin() || course.teacherId === user.id;

// --- What each tab shows ---
const KINDS = {
  students: {
    label: "Students", one: "student", many: "students", mayAdd: isAdmin,
    searchHint: "Name, matric number, department or email",
    columns: [["Name", "name"], ["Matric number", "matricNumber"], ["Department", "department"], ["Email", "email"]],
    title: (r) => r.name,
    fields: () => [
      { name: "name", label: "Name" },
      { name: "matricNumber", label: "Matric number", optional: true },
      { name: "age", label: "Age", type: "number" },
      { name: "department", label: "Department", suggestions: departments },
      { name: "email", label: "Email", type: "email" },
      { name: "parentName", label: "Parent's name", optional: true },
      { name: "parentPhone", label: "Parent's phone", type: "tel", optional: true },
    ],
    actions: (r) => [
      ["Report", () => openReport(r, school.schoolName)],
      ["Courses", () => openPlaces(r, true, mayRun)],
      ...(isAdmin() ? [["Edit", () => openEdit(r)], ["Delete", () => openDelete(r)]] : []),
    ],
    warning: "This removes the student, their scores and their attendance for good. It cannot be undone.",
  },
  courses: {
    label: "Courses", one: "course", many: "courses", mayAdd: isAdmin,
    searchHint: "Title, code or instructor",
    columns: [["Title", "title"], ["Code", "code"], ["Instructor", "instructor"]],
    title: (r) => r.title,
    actions: (r) => [
      ...(mayRun(r) ? [["Attendance", () => openAttendance(r)], ["Scores", () => openScores(r)]] : []),
      ["Students", () => openPlaces(r, false, mayRun)],
      ...(isAdmin() ? [["Edit", () => openEdit(r)], ["Delete", () => openDelete(r)]] : []),
    ],
    warning: "This removes the course with all its scores and attendance for good. It cannot be undone.",
  },
  users: {
    label: "Teachers", one: "account", many: "accounts", mayAdd: isAdmin, adminOnly: true,
    searchHint: "Name or email",
    columns: [["Name", "name"], ["Email", "email"], ["Role", (r) => (r.role === "admin" ? "Admin" : "Teacher")], ["Can log in", (r) => (r.active ? "Yes" : "No")]],
    title: (r) => r.name,
    actions: (r) => [["Edit", () => openEdit(r)], ...(r.id === user.id ? [] : [["Reset password", () => openReset(r)]])],
  },
};
const ROLES = [["teacher", "Teacher"], ["admin", "Admin"]];
const state = { kind: "students", page: 1, request: 0 };

// --- Before logging in ---
function showGate({ title, hint, fields, go, onSubmit }) {
  closeDialog();
  $("app").hidden = true;
  $("gate").hidden = false;
  $("rows").replaceChildren();
  $("gate-title").textContent = title;
  $("gate-hint").textContent = hint;
  $("gate-problem").textContent = "";
  $("gate-go").textContent = go;
  $("gate-fields").replaceChildren(...fields.map((f) => field(f)));
  const form = $("gate-form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if ($("gate-go").disabled) return;
    $("gate-go").disabled = true;
    try {
      await onSubmit(readFields(form, fields));
      await start();
    } catch (err) {
      showErrors(form, fields, $("gate-problem"), err);
    }
    $("gate-go").disabled = false;
  };
  form.elements[fields[0].name].focus();
}

const newPassword = { name: "password", label: "New password, at least 10 characters", type: "password", autocomplete: "new-password" };
const currentPassword = { name: "current", label: "Current password", type: "password", autocomplete: "current-password" };

const showLogin = (hint = "Log in to continue.") => showGate({
  title: school.schoolName, hint, go: "Log in",
  fields: [
    { name: "email", label: "Email", type: "email", autocomplete: "username" },
    { name: "password", label: "Password", type: "password", autocomplete: "current-password" },
  ],
  onSubmit: (body) => api("auth/login", "POST", body),
});

const showSetup = () => showGate({
  title: "Create the admin account", go: "Create account",
  hint: "This is the first time the app has run. The setup code is in the terminal window where you started it.",
  fields: [
    { name: "code", label: "Setup code" },
    { name: "name", label: "Your name", autocomplete: "name" },
    { name: "email", label: "Email", type: "email", autocomplete: "username" },
    { ...newPassword, label: "Password, at least 10 characters" },
  ],
  onSubmit: (body) => api("auth/setup", "POST", body),
});

const showFirstPassword = () => showGate({
  title: `Welcome, ${user.name}`, go: "Save password",
  hint: "Choose your own password. Nobody else will know it.",
  fields: [{ ...currentPassword, label: "Temporary password you were given" }, newPassword],
  onSubmit: (body) => api("auth/password", "PUT", body),
});

function applySchool() {
  document.title = school.schoolName;
  $("school").textContent = school.schoolName;
  document.documentElement.style.setProperty("--main", school.colour);
}

async function start() {
  const { data } = await api("auth/status");
  ({ user, school } = data);
  applySchool();
  if (data.needsSetup) return showSetup();
  if (!user) return showLogin();
  if (user.mustChangePassword) return showFirstPassword();
  $("gate").hidden = true;
  $("gate-fields").replaceChildren(); // do not keep the typed password around
  $("app").hidden = false;
  $("who").textContent = user.name;
  $("tabs").replaceChildren(
    ...Object.entries(KINDS).filter(([, k]) => !k.adminOnly || isAdmin())
      .map(([name, k]) => el("button", { type: "button", className: "tab", textContent: k.label, dataset: { kind: name }, onclick: () => showKind(name) })),
    ...(isAdmin() ? [el("button", { type: "button", className: "tab", textContent: "School", onclick: openSchool })] : [])
  );
  $("mine").checked = !isAdmin();
  showKind(isAdmin() ? "students" : "courses");
}
onLoggedOut(() => { if (user) { user = null; showLogin("You have been logged out. Log in again to continue."); } });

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
  const mine = state.kind === "courses" && !isAdmin() && $("mine").checked;
  if (search) query.set("search", search);
  if (department) query.set("department", department);
  if (mine) query.set("mine", "1");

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
  $("count").textContent = `${result.total} ${result.total === 1 ? kind.one : kind.many}${search || department ? " found" : ""}`;
  $("head").replaceChildren(...kind.columns.map(([label]) => el("th", { scope: "col", textContent: label })), el("th", { scope: "col", ariaLabel: "Actions" }));
  $("rows").replaceChildren(...result.data.map(row));
  $("empty").hidden = result.total > 0;
  $("empty").textContent = search || department ? `No ${kind.many} match. Try a shorter search${state.kind === "students" ? " or another department" : ""}.`
    : mine ? "No courses are assigned to you yet. Ask your admin to add you to one."
    : kind.mayAdd() ? `No ${kind.many} yet. Press "Add ${kind.one}" to create the first one.` : `No ${kind.many} yet.`;
  $("pager").hidden = pages === 1;
  $("page").textContent = `Page ${state.page} of ${pages}`;
  $("prev").disabled = state.page === 1;
  $("next").disabled = state.page === pages;
}

function row(record) {
  const kind = KINDS[state.kind];
  const title = kind.title(record);
  return el("tr", {},
    ...kind.columns.map(([label, key], i) => el("td", {
      textContent: (typeof key === "function" ? key(record) : record[key]) ?? "None",
      dataset: i ? { label } : {},
    })),
    el("td", {}, el("div", { className: "row-actions" }, ...kind.actions(record).map(([text, run]) => el("button", {
      type: "button", textContent: text, ariaLabel: `${text}: ${title}`,
      async onclick() {
        try { await run(); } catch (err) { showProblem(err.message); }
      },
    })))));
}

// Department choices come from the records themselves.
async function loadDepartments() {
  const { data } = await api("students");
  departments = [...new Set(data.map((s) => s.department))].sort((a, b) => a.localeCompare(b));
  const chosen = $("department").value;
  $("department").replaceChildren(el("option", { value: "", textContent: "All departments" }), ...departments.map((n) => el("option", { value: n, textContent: n })));
  $("department").value = departments.includes(chosen) ? chosen : "";
}

async function refresh() {
  if (state.kind === "students") {
    try { await loadDepartments(); } catch { /* load() reports the problem */ }
  }
  await load();
}

function showKind(name) {
  const kind = KINDS[name];
  state.kind = name;
  state.page = 1;
  document.querySelectorAll(".tab[data-kind]").forEach((t) => t.setAttribute("aria-pressed", t.dataset.kind === name));
  $("search").value = "";
  $("search").placeholder = kind.searchHint;
  $("department-wrap").hidden = name !== "students";
  $("mine-wrap").hidden = name !== "courses" || isAdmin();
  $("export").hidden = name !== "students" || !isAdmin();
  $("add").hidden = !kind.mayAdd();
  $("add").textContent = `Add ${kind.one}`;
  refresh();
}

// --- Add, edit and delete ---
async function openEdit(record) {
  const kindName = state.kind;
  const kind = KINDS[kindName];
  let fields;
  if (kindName === "courses") {
    const { data } = await api("users");
    const teachers = data.filter((u) => u.active || u.id === record?.teacherId);
    fields = [
      { name: "title", label: "Title" },
      { name: "code", label: "Code" },
      { name: "teacherId", label: "Teacher", number: true, options: [["", "Nobody with an account"], ...teachers.map((t) => [String(t.id), t.name])] },
      { name: "instructor", label: "Instructor's name" },
    ];
  } else if (kindName === "users") {
    fields = [{ name: "name", label: "Name" }, { name: "email", label: "Email", type: "email" }, { name: "role", label: "Role", options: ROLES }];
    if (record) fields.push({ name: "active", label: "Can log in", options: [["true", "Yes"], ["false", "No"]] });
  } else {
    fields = kind.fields();
  }

  openDialog({
    title: record ? `Edit ${kind.title(record)}` : `Add ${kind.one}`,
    fields,
    action: "Save",
    body: fields.map((f) => field(f, record?.[f.name] === undefined || record[f.name] === null ? undefined : String(record[f.name]))),
    async onSubmit(form) {
      const body = readFields(form, fields);
      if ("active" in body) body.active = body.active === "true";
      const result = await api(record ? `${kindName}/${record.id}` : kindName, record ? "PUT" : "POST", body);
      if (record && kindName === "users" && record.id === user.id) {
        user = result.data;
        $("who").textContent = user.name;
      }
      await refresh();
      if (result.temporaryPassword) { showTemporary(result); return true; }
    },
  });

  // The name comes from the account when a teacher is chosen.
  if (kindName === "courses") {
    const form = $("dialog-form");
    const sync = () => {
      const { teacherId, instructor } = form.elements;
      instructor.readOnly = teacherId.value !== "";
      if (teacherId.value) instructor.value = teacherId.selectedOptions[0].textContent;
    };
    form.elements.teacherId.onchange = sync;
    sync();
  }
}

function showTemporary({ data, temporaryPassword }) {
  openDialog({
    title: `Password for ${data.name}`,
    close: "Done",
    body: [
      el("p", { textContent: `Give this to ${data.name} privately. They log in with ${data.email} and will choose their own password straight away.` }),
      el("p", { className: "secret", textContent: temporaryPassword }),
      el("p", { className: "hint", textContent: "It is shown only once. If it gets lost, press Reset password to make a new one." }),
    ],
  });
}

const openReset = (record) => openDialog({
  title: `Reset the password for ${record.name}?`,
  action: "Reset password",
  body: [el("p", { textContent: "Their old password stops working and they are logged out everywhere. You will get a new temporary password to give them." })],
  async onSubmit() {
    showTemporary(await api(`users/${record.id}/reset`, "POST"));
    return true;
  },
});

function openDelete(record) {
  const kindName = state.kind;
  const kind = KINDS[kindName];
  openDialog({
    title: `Delete ${kind.title(record)}?`,
    action: "Delete", danger: true, close: "Keep it",
    body: [el("p", { textContent: kind.warning })],
    async onSubmit() {
      await api(`${kindName}/${record.id}`, "DELETE");
      await refresh();
    },
  });
}

// --- School and account ---
function openSchool() {
  const fields = [{ name: "schoolName", label: "School name" }, { name: "colour", label: "Main colour", type: "color" }];
  openDialog({
    title: "Your school", fields, action: "Save",
    body: fields.map((f) => field(f, school[f.name])),
    async onSubmit(form) {
      ({ data: school } = await api("settings", "PUT", readFields(form, fields)));
      applySchool();
    },
  });
}

$("password").onclick = () => {
  const fields = [currentPassword, newPassword];
  openDialog({
    title: "Change password", fields, action: "Save",
    body: [...fields.map((f) => field(f)), el("p", { className: "hint", textContent: "This logs you out on every other device." })],
    onSubmit: async (form) => { await api("auth/password", "PUT", readFields(form, fields)); },
  });
};
$("logout").onclick = async () => {
  try {
    await api("auth/logout", "POST");
    await start();
  } catch (err) {
    showProblem(err.message);
  }
};

// --- Wiring ---
$("add").onclick = () => openEdit().catch((err) => showProblem(err.message));
$("prev").onclick = () => { state.page--; load(); };
$("next").onclick = () => { state.page++; load(); };
$("department").onchange = $("mine").onchange = () => { state.page = 1; load(); };
let typing;
$("search").oninput = () => {
  clearTimeout(typing);
  typing = setTimeout(() => { state.page = 1; load(); }, 250);
};

start().catch((err) => {
  document.body.prepend(el("p", { className: "problem", textContent: err.message, attrs: { role: "alert" } }));
});
