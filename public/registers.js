// Attendance, scores, course places and the printable report.
import { $, api, el, openDialog } from "./ui.js";

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};
const person = (r) => [r.name, r.matricNumber].filter(Boolean).join(", ");
const problem = (message) => { $("dialog-problem").textContent = message; };
const nobody = () => el("p", { className: "hint", textContent: "Nobody is on this course yet. Use the Students button to add them." });

// --- Attendance ---
export function openAttendance(course) {
  const date = el("input", { type: "date", id: "register-date", value: today(), max: today() });
  const list = el("div", { className: "marks" });
  const allPresent = el("button", { type: "button", textContent: "Mark everyone present" });
  let saved = "", students = [], shownDate = date.value, request = 0;
  const marks = () => students.map((s) => ({
    studentId: s.studentId,
    status: list.querySelector(`input[name="mark-${s.studentId}"]:checked`)?.value ?? null,
  }));
  const changed = () => JSON.stringify(marks()) !== saved;

  async function show() {
    const current = ++request;
    problem("");
    try {
      const { data } = await api(`courses/${course.id}/attendance?date=${encodeURIComponent(date.value)}`);
      if (current !== request) return;
      students = data;
      shownDate = date.value;
      list.replaceChildren(...(data.length ? data.map(line) : [nobody()]));
      saved = JSON.stringify(marks());
    } catch (err) {
      if (current !== request) return;
      students = [];
      saved = "[]";
      list.replaceChildren();
      problem(err.message);
    }
    allPresent.disabled = !students.length;
    const save = $("dialog-actions").querySelector("[type=submit]");
    if (save) save.disabled = !students.length;
  }

  function line(s) {
    return el("fieldset", {}, el("legend", { textContent: person(s) }),
      ...["present", "late", "absent"].map((status) => el("label", { className: `mark ${status}` },
        el("input", { type: "radio", name: `mark-${s.studentId}`, value: status, checked: s.status === status }),
        el("span", { textContent: status[0].toUpperCase() + status.slice(1) }))));
  }

  date.onchange = () => {
    if (changed() && !confirm("Change the date without saving?")) { date.value = shownDate; return; }
    show();
  };
  allPresent.onclick = () => list.querySelectorAll('input[value="present"]').forEach((i) => { i.checked = true; });

  openDialog({
    title: `Attendance for ${course.title}`,
    wide: true,
    close: "Close",
    action: "Save attendance",
    hasChanges: changed,
    body: [
      el("div", { className: "bar" }, el("div", {}, el("label", { htmlFor: "register-date", textContent: "Date" }), date), allPresent),
      list,
    ],
    async onSubmit() {
      const records = marks();
      await api(`courses/${course.id}/attendance`, "PUT", { date: shownDate, records });
      saved = JSON.stringify(records);
    },
  });
  show();
}

// --- Scores ---
export async function openScores(course) {
  const { data, limits } = await api(`courses/${course.id}/scores`);
  const rows = data.map((s) => {
    const input = (key, label, max) => el("input", {
      type: "number", min: 0, max, step: "any", value: s[key] ?? "", ariaLabel: `${label} for ${s.name}`, dataset: { key },
    });
    const grade = el("td", { textContent: s.grade ? `${s.total} (${s.grade})` : "Pending" });
    return el("tr", { dataset: { id: s.studentId } },
      el("td", { textContent: person(s) }),
      el("td", {}, input("caScore", "CA", limits.ca)),
      el("td", {}, input("examScore", "Exam", limits.exam)),
      grade);
  });
  const read = () => rows.map((row) => {
    const value = (key) => {
      const input = row.querySelector(`[data-key="${key}"]`);
      if (input.validity.badInput) throw new Error(`${input.ariaLabel} must be a number`);
      return input.value === "" ? null : Number(input.value);
    };
    return { studentId: Number(row.dataset.id), caScore: value("caScore"), examScore: value("examScore") };
  });
  const saved = JSON.stringify(read());
  openDialog({
    title: `Scores for ${course.title}`,
    wide: true,
    close: "Close",
    action: rows.length ? "Save scores" : null,
    hasChanges: () => { try { return JSON.stringify(read()) !== saved; } catch { return true; } },
    body: rows.length ? [
      el("p", { className: "hint", textContent: "Leave a box empty if there is no score yet. The grade appears once both scores are saved." }),
      el("table", { className: "scores" },
        el("thead", {}, el("tr", {}, ...["Student", `CA (${limits.ca})`, `Exam (${limits.exam})`, "Total"].map((t) => el("th", { scope: "col", textContent: t })))),
        el("tbody", {}, ...rows)),
    ] : [nobody()],
    async onSubmit() {
      await api(`courses/${course.id}/scores`, "PUT", { records: read() });
      await openScores(course); // show the new grades
      return true;
    },
  });
}

// --- Who is on which course ---
export async function openPlaces(record, fromStudent, mayChange) {
  const other = fromStudent ? "courses" : "students";
  const [all, current] = await Promise.all([api(other), api(`${fromStudent ? "students" : "courses"}/${record.id}/${other}`)]);
  const joined = new Set(current.data.map((r) => r.id));
  const editable = all.data.some((item) => mayChange(fromStudent ? item : record));
  const items = editable ? all.data : current.data;
  openDialog({
    title: fromStudent ? `Courses for ${record.name}` : `Students on ${record.title}`,
    close: "Done",
    body: [
      ...(editable ? [el("p", { className: "hint", textContent: "Tick to add, untick to remove. Changes save straight away." })] : []),
      items.length ? el("div", { className: "links" }, ...items.map((item) => {
        const [course, student] = fromStudent ? [item, record] : [record, item];
        const box = el("input", { type: "checkbox", checked: joined.has(item.id), disabled: !mayChange(course) });
        box.onchange = async () => {
          box.disabled = true;
          problem("");
          try {
            await api(`courses/${course.id}/enroll/${student.id}`, box.checked ? "POST" : "DELETE");
          } catch (err) {
            box.checked = !box.checked;
            problem(err.message);
          }
          box.disabled = false;
          box.focus();
        };
        return el("label", {}, box, el("span", { textContent: fromStudent ? `${item.code}: ${item.title}` : `${item.name}, ${item.department}` }));
      })) : el("p", { className: "hint", textContent: editable ? `There are no ${other} yet.` : `No ${other} to show.` }),
    ],
  });
}

// --- Report ---
export async function openReport(record, school) {
  const { data: { student, courses } } = await api(`students/${record.id}/report`);
  const facts = [["Matric number", student.matricNumber], ["Department", student.department], ["Age", student.age], ["Parent", [student.parentName, student.parentPhone].filter(Boolean).join(", ")]];
  const row = (c) => {
    const { present, late, absent } = c.attendance;
    const days = present + late + absent;
    const cells = [
      ["Course", `${c.code}: ${c.title}`], ["CA", c.caScore ?? "None"], ["Exam", c.examScore ?? "None"],
      ["Total", c.total ?? "None"], ["Grade", c.grade ?? "None"],
      ["Attendance", days ? `${Math.round(((present + late) / days) * 100)}% of ${days} day${days === 1 ? "" : "s"}` : "Not marked"],
    ];
    return el("tr", {}, ...cells.map(([label, value]) => el("td", { textContent: value, dataset: { label } })));
  };
  openDialog({
    title: `Report for ${student.name}`,
    wide: true,
    close: "Close",
    extra: [el("button", { type: "button", textContent: "Print or save as PDF", onclick: () => window.print() })],
    body: [
      el("p", { className: "print-only", textContent: school }),
      el("dl", { className: "facts" }, ...facts.filter(([, v]) => v).map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: v })))),
      courses.length ? el("table", { className: "report" },
        el("thead", {}, el("tr", {}, ...["Course", "CA", "Exam", "Total", "Grade", "Attendance"].map((t) => el("th", { scope: "col", textContent: t })))),
        el("tbody", {}, ...courses.map(row))) : el("p", { className: "hint", textContent: "This student is not on any course yet." }),
      el("p", { className: "hint", textContent: "Late counts as attended. A is 70 and above, B 60, C 50, D 45, E 40, and F is below 40." }),
    ],
  });
}
