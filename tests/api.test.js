import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

process.env.DB_FILE = ":memory:";
for (const key of ["DB_HOST", "DB_NAME", "DB_USER", "API_KEY", "EMAIL_USER", "EMAIL_PASS"]) process.env[key] = "";

const { connectDB, sequelize } = await import("../src/config/db.js");
const { default: app } = await import("../src/app.js");
const { prepareSetup } = await import("../src/services/authService.js");

let server, base;
before(async () => {
  await connectDB();
  server = app.listen(0);
  await new Promise((done) => server.once("listening", done));
  base = `http://localhost:${server.address().port}`;
});
// Most tests act as the admin. `cookie` is whoever is logged in now.
let cookie, setupCode;
const boss = { name: "Head Admin", email: "admin@example.com", password: "correct horse battery" };
beforeEach(async () => {
  await sequelize.sync({ force: true });
  setupCode = await prepareSetup();
  cookie = "";
  assert.equal((await call("POST", "/api/auth/setup", { ...boss, code: setupCode })).status, 201);
});
after(async () => {
  server.close();
  await sequelize.close();
});

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", cookie, ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const sent = res.headers.get("set-cookie");
  if (sent) cookie = sent.split(";")[0];
  return { status: res.status, ...(await res.json()) };
}

async function addTeacher(name = "Tola Ade", email = "tola@example.com") {
  const res = await call("POST", "/api/users", { name, email, role: "teacher" });
  return { ...res.data, temporaryPassword: res.temporaryPassword };
}

// Logs in as a teacher who has already chosen a password. Returns the admin's cookie.
async function becomeTeacher(teacher, password = "teacher password one") {
  const admin = cookie;
  await call("POST", "/api/auth/login", { email: teacher.email, password: teacher.temporaryPassword });
  assert.equal((await call("PUT", "/api/auth/password", { current: teacher.temporaryPassword, password })).status, 200);
  return admin;
}

const ada = { name: "Ada Obi", age: 20, department: "Physics", email: "ada@example.com", matricNumber: "sms/1" };
const physics = { title: "Mechanics", code: "phy101", instructor: "Dr Eze" };
const add = async (kind, body) => (await call("POST", `/api/${kind}`, body)).data;

test("the dashboard is served", async () => {
  const res = await fetch(base);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Student Management/);
});

test("a student can be added, read, updated and deleted", async () => {
  const created = await call("POST", "/api/students", ada);
  assert.equal(created.status, 201);
  assert.equal(created.data.matricNumber, "SMS/1");
  const url = `/api/students/${created.data.id}`;
  assert.equal((await call("PUT", url, { age: 21 })).data.age, 21);
  assert.equal((await call("GET", url)).data.name, "Ada Obi");
  assert.equal((await call("DELETE", url)).status, 200);
  assert.equal((await call("GET", url)).status, 404);
});

test("an empty list is a success, not an error", async () => {
  const res = await call("GET", "/api/students");
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, []);
});

test("the older addresses still work", async () => {
  assert.equal((await call("POST", "/students", ada)).status, 201);
  assert.equal((await call("GET", "/courses")).status, 200);
});

test("bad details are rejected with a reason for each field", async () => {
  const res = await call("POST", "/api/students", { name: " ", age: -4, department: 7, email: "x@" });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(res.errors).sort(), ["age", "department", "email", "name"]);
});

test("a request cannot choose its own id", async () => {
  assert.notEqual((await add("students", { ...ada, id: 999 })).id, 999);
});

test("duplicates are refused when adding and when updating", async () => {
  await add("students", ada);
  assert.equal((await call("POST", "/api/students", { ...ada, matricNumber: "2", email: "ADA@example.com" })).message, "Email already exists");
  assert.equal((await call("POST", "/api/students", { ...ada, email: "b@example.com" })).message, "Matric number already exists");
  const other = await add("students", { ...ada, matricNumber: "", email: "b@example.com" });
  assert.equal((await call("PUT", `/api/students/${other.id}`, { email: ada.email })).status, 409);
});

test("several students may have no matric number", async () => {
  const { matricNumber, ...plain } = ada;
  await add("students", plain);
  assert.equal((await call("POST", "/api/students", { ...plain, email: "b@example.com" })).status, 201);
});

test("students can be searched, filtered and paged", async () => {
  for (const [i, name] of ["Ada", "Bola", "Chidi"].entries()) {
    await add("students", { name, age: 20, department: i ? "Maths" : "Physics", email: `${name}@example.com`, matricNumber: `M${i}` });
  }
  assert.deepEqual((await call("GET", "/api/students?search=bol")).data.map((s) => s.name), ["Bola"]);
  assert.equal((await call("GET", "/api/students?search=m2")).total, 1);
  assert.equal((await call("GET", "/api/students?department=Maths")).total, 2);
  const page = await call("GET", "/api/students?page=2&limit=2");
  assert.equal(page.total, 3);
  assert.deepEqual(page.data.map((s) => s.name), ["Chidi"]);
  assert.equal((await call("GET", "/api/students?limit=0")).status, 400);
});

test("students can join and leave courses", async () => {
  const student = await add("students", ada);
  const course = await add("courses", physics);
  const url = `/api/courses/${course.id}/enroll/${student.id}`;
  assert.equal((await call("POST", url)).status, 201);
  assert.equal((await call("POST", url)).status, 409);
  assert.equal((await call("GET", `/api/students/${student.id}/courses`)).data[0].code, "PHY101");
  assert.equal((await call("GET", `/api/courses/${course.id}/students`)).total, 1);
  assert.equal((await call("DELETE", url)).status, 200);
  assert.equal((await call("DELETE", url)).status, 404);
});

test("deleting a student clears their enrolments", async () => {
  const student = await add("students", ada);
  const course = await add("courses", physics);
  await call("POST", `/api/courses/${course.id}/enroll/${student.id}`);
  await call("DELETE", `/api/students/${student.id}`);
  assert.equal((await call("GET", `/api/courses/${course.id}/students`)).total, 0);
});

test("broken requests get clear answers", async () => {
  assert.equal((await call("POST", "/api/students", "{oops")).status, 400);
  assert.equal((await call("POST", "/api/students")).status, 400);
  assert.equal((await call("GET", "/api/students/abc")).status, 400);
  assert.equal((await call("GET", "/api/nothing")).status, 404);
});

test("nothing is visible without logging in", async () => {
  cookie = "";
  for (const path of ["/api/students", "/students", "/api/courses", "/courses", "/api/users", "/api/students/export", "/api/students/1/report"]) {
    assert.equal((await call("GET", path)).status, 401, path);
  }
  assert.equal((await call("PUT", "/api/settings", { schoolName: "X", colour: "#000000" })).status, 401);
});

test("the API key works as an admin for scripts", async (t) => {
  process.env.API_KEY = "secret";
  t.after(() => { process.env.API_KEY = ""; });
  cookie = "";
  assert.equal((await call("GET", "/api/users", undefined, { "x-api-key": "wrong" })).status, 401);
  assert.equal((await call("GET", "/api/users", undefined, { "x-api-key": "secret" })).status, 200);
});

test("setup needs the terminal code and only works once", async () => {
  assert.equal((await call("POST", "/api/auth/setup", { ...boss, email: "b@example.com", code: setupCode })).status, 409);
  await sequelize.sync({ force: true });
  setupCode = await prepareSetup();
  assert.equal((await call("POST", "/api/auth/setup", { ...boss, code: "WRONG" })).status, 400);
  const two = await Promise.all(["a", "b"].map((n) => call("POST", "/api/auth/setup", { ...boss, email: `${n}@example.com`, code: setupCode })));
  assert.deepEqual(two.map((r) => r.status).sort(), [201, 409]);
});

test("logging in, out and with a wrong password", async () => {
  const old = cookie;
  await call("POST", "/api/auth/logout");
  cookie = old;
  assert.equal((await call("GET", "/api/students")).status, 401, "an old cookie stops working");
  assert.equal((await call("POST", "/api/auth/login", { email: boss.email, password: "wrong" })).status, 401);
  const res = await call("POST", "/api/auth/login", { email: " ADMIN@example.com ", password: boss.password });
  assert.equal(res.status, 200);
  assert.equal(res.data.passwordHash, undefined);
  assert.equal((await call("GET", "/api/students")).status, 200);
});

test("password guessing is stopped, even in parallel", async () => {
  const tries = await Promise.all(Array.from({ length: 12 }, () => call("POST", "/api/auth/login", { email: "victim@example.com", password: "guess" })));
  assert.equal(tries.filter((r) => r.status === 401).length, 5);
  assert.equal(tries.filter((r) => r.status === 429).length, 7);
});

test("other websites cannot send requests through a logged in browser", async () => {
  assert.equal((await call("POST", "/api/students", ada, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call("POST", "/api/students", ada, { origin: base })).status, 201);
});

test("a new teacher must choose a password before seeing anything", async () => {
  const teacher = await addTeacher();
  await call("POST", "/api/auth/login", { email: teacher.email, password: teacher.temporaryPassword });
  assert.equal((await call("GET", "/api/students")).status, 403);
  assert.equal((await call("PUT", "/api/auth/password", { current: teacher.temporaryPassword, password: "short" })).status, 400);
  assert.equal((await call("PUT", "/api/auth/password", { current: teacher.temporaryPassword, password: teacher.temporaryPassword })).status, 400);
  assert.equal((await call("PUT", "/api/auth/password", { current: teacher.temporaryPassword, password: "a much better one" })).status, 200);
  assert.equal((await call("GET", "/api/students")).status, 200);
});

test("teachers see everyone but only change their own courses", async () => {
  const teacher = await addTeacher();
  const student = await add("students", ada);
  const mine = await add("courses", { title: "Mine", code: "M1", teacherId: teacher.id });
  const other = await add("courses", physics);
  assert.equal(mine.instructor, "Tola Ade");
  await becomeTeacher(teacher);

  assert.equal((await call("GET", "/api/students")).total, 1);
  assert.equal((await call("GET", "/api/courses")).total, 2);
  assert.deepEqual((await call("GET", "/api/courses?mine=1")).data.map((c) => c.id), [mine.id]);
  assert.equal((await call("GET", `/api/students/${student.id}/report`)).status, 200);

  const today = new Date().toISOString().slice(0, 10);
  const attendance = { date: today, records: [{ studentId: student.id, status: "present" }] };
  const scores = { records: [{ studentId: student.id, caScore: 30, examScore: 41 }] };
  assert.equal((await call("POST", `/api/courses/${mine.id}/enroll/${student.id}`)).status, 201);
  assert.equal((await call("PUT", `/api/courses/${mine.id}/attendance`, attendance)).status, 200);
  assert.equal((await call("PUT", `/api/courses/${mine.id}/scores`, scores)).status, 200);

  for (const [method, path, body] of [
    ["POST", `/api/courses/${other.id}/enroll/${student.id}`],
    ["DELETE", `/api/courses/${other.id}/enroll/${student.id}`],
    ["GET", `/api/courses/${other.id}/attendance?date=${today}`],
    ["PUT", `/api/courses/${other.id}/attendance`, attendance],
    ["GET", `/api/courses/${other.id}/scores`],
    ["PUT", `/api/courses/${other.id}/scores`, scores],
    ["PUT", `/api/courses/${other.id}`, { teacherId: teacher.id }],
    ["PUT", `/api/courses/${mine.id}`, { title: "Changed" }],
    ["DELETE", `/api/courses/${mine.id}`],
    ["POST", "/api/courses", physics],
    ["POST", "/api/students", ada],
    ["PUT", `/api/students/${student.id}`, { age: 30 }],
    ["DELETE", `/api/students/${student.id}`],
    ["GET", "/api/students/export"],
    ["GET", "/api/users"],
    ["POST", "/api/users", { name: "X", email: "x@example.com", role: "admin" }],
    ["PUT", `/api/users/${teacher.id}`, { role: "admin" }],
    ["POST", `/api/users/${teacher.id}/reset`],
    ["PUT", "/api/settings", { schoolName: "X", colour: "#000000" }],
  ]) assert.equal((await call(method, path, body)).status, 403, `${method} ${path}`);
});

test("switching off an account or resetting it ends access at once", async () => {
  const teacher = await addTeacher();
  const admin = await becomeTeacher(teacher);
  const teacherCookie = cookie;
  cookie = admin;
  assert.equal((await call("PUT", `/api/users/${teacher.id}`, { active: false })).status, 200);
  cookie = teacherCookie;
  assert.equal((await call("GET", "/api/students")).status, 401);
  assert.equal((await call("POST", "/api/auth/login", { email: teacher.email, password: "teacher password one" })).status, 401);
  cookie = admin;
  await call("PUT", `/api/users/${teacher.id}`, { active: true });
  const reset = await call("POST", `/api/users/${teacher.id}/reset`);
  assert.equal((await call("POST", "/api/auth/login", { email: teacher.email, password: reset.temporaryPassword })).data.mustChangePassword, true);
});

test("an admin cannot lock themselves out, and renaming a teacher updates courses", async () => {
  const me = (await call("GET", "/api/auth/status")).data.user;
  assert.equal((await call("PUT", `/api/users/${me.id}`, { role: "teacher" })).status, 400);
  assert.equal((await call("PUT", `/api/users/${me.id}`, { active: false })).status, 400);
  const teacher = await addTeacher();
  const course = await add("courses", { title: "T", code: "T1", teacherId: teacher.id });
  await call("PUT", `/api/users/${teacher.id}`, { name: "Tola Bello" });
  assert.equal((await call("GET", `/api/courses/${course.id}`)).data.instructor, "Tola Bello");
  assert.equal((await call("PUT", `/api/courses/${course.id}`, { teacherId: null, instructor: "Guest" })).data.teacherId, null);
  assert.equal((await call("POST", "/api/courses", { title: "T", code: "T2", teacherId: 99 })).status, 400);
});

test("attendance and scores feed the report", async () => {
  const student = await add("students", ada);
  const outsider = await add("students", { ...ada, matricNumber: "x", email: "x@example.com" });
  const course = await add("courses", physics);
  await call("POST", `/api/courses/${course.id}/enroll/${student.id}`);
  const url = `/api/courses/${course.id}`;
  const mark = (date, status, studentId = student.id) => call("PUT", `${url}/attendance`, { date, records: [{ studentId, status }] });
  await mark("2026-01-12", "present");
  await mark("2026-01-13", "absent");
  await mark("2026-01-13", "late"); // a correction replaces the first mark
  await mark("2026-01-14", "absent");
  await mark("2026-01-14", null); // and a mark can be cleared
  assert.equal((await call("GET", `${url}/attendance?date=2026-01-13`)).data[0].status, "late");
  for (const bad of ["2026-02-30", "2999-01-01", "today", undefined]) assert.equal((await mark(bad, "present")).status, 400, String(bad));
  assert.equal((await mark("2026-01-12", "asleep")).status, 400);
  assert.equal((await mark("2026-01-12", "present", outsider.id)).status, 400);

  const score = (caScore, examScore) => call("PUT", `${url}/scores`, { records: [{ studentId: student.id, caScore, examScore }] });
  assert.equal((await score(41, 10)).status, 400);
  assert.equal((await score(10, -1)).status, 400);
  assert.equal((await score("30", 40)).status, 400);
  await score(29.5, null);
  assert.equal((await call("GET", `${url}/scores`)).data[0].grade, null);
  for (const [ca, exam, grade] of [[30, 40, "A"], [30, 39.5, "B"], [20, 30, "C"], [15, 30, "D"], [10, 30, "E"], [0, 0, "F"]]) {
    await score(ca, exam);
    assert.equal((await call("GET", `${url}/scores`)).data[0].grade, grade);
  }
  const [line] = (await call("GET", `/api/students/${student.id}/report`)).data.courses;
  assert.deepEqual(line.attendance, { present: 1, late: 1, absent: 0 });
  assert.equal(line.total, 0);
  assert.equal((await call("DELETE", `${url}/enroll/${student.id}`)).status, 409, "scores are not thrown away by accident");
  await score(null, null);
  assert.equal((await call("DELETE", `${url}/enroll/${student.id}`)).status, 200);
});

test("the school name and colour can be changed", async () => {
  assert.equal((await call("PUT", "/api/settings", { schoolName: "Hope College", colour: "#7a1f2b" })).status, 200);
  assert.equal((await call("PUT", "/api/settings", { schoolName: "Hope College", colour: "#ffee00" })).status, 400);
  cookie = "";
  assert.deepEqual((await call("GET", "/api/auth/status")).data.school, { schoolName: "Hope College", colour: "#7A1F2B" });
});

test("parent details are optional and checked, and the export is safe to open", async () => {
  assert.ok((await call("POST", "/api/students", { ...ada, parentPhone: "call me" })).errors.parentPhone);
  await add("students", { ...ada, name: '=HYPERLINK("x")', parentName: "Mrs Obi", parentPhone: "+234 803 123 4567" });
  const res = await fetch(`${base}/api/students/export`, { headers: { cookie } });
  const text = await res.text();
  assert.match(res.headers.get("content-type"), /text\/csv/);
  assert.ok(text.includes(`"'=HYPERLINK(""x"")"`) && text.includes('"+234 803 123 4567"'));
});

test("a database from the first version is upgraded and keeps its records", async (t) => {
  process.env.API_KEY = "secret";
  t.after(() => { process.env.API_KEY = ""; });
  const key = { "x-api-key": "secret" };
  await sequelize.drop();
  await sequelize.query("CREATE TABLE students (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(255) NOT NULL, age INTEGER NOT NULL, department VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL UNIQUE, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL)");
  await sequelize.query("INSERT INTO students VALUES (1, 'Old Student', 30, 'Law', 'old@example.com', '2025-01-01', '2025-01-01')");
  await connectDB();
  const { data } = await call("GET", "/api/students", undefined, key);
  assert.equal(data[0].name, "Old Student");
  assert.equal(data[0].matricNumber, null);
  assert.equal((await call("PUT", "/api/students/1", { parentName: "Mr Student" }, key)).data.parentName, "Mr Student");
});
