import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

process.env.DB_FILE = ":memory:";
for (const key of ["DB_HOST", "DB_NAME", "DB_USER", "API_KEY", "EMAIL_USER", "EMAIL_PASS"]) process.env[key] = "";

const { connectDB, sequelize } = await import("../src/config/db.js");
const { default: app } = await import("../src/app.js");

let server, base;
before(async () => {
  await connectDB();
  server = app.listen(0);
  await new Promise((done) => server.once("listening", done));
  base = `http://localhost:${server.address().port}`;
});
beforeEach(() => sequelize.sync({ force: true }));
after(async () => {
  server.close();
  await sequelize.close();
});

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: res.status, ...(await res.json()) };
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

test("the API key protects every record when it is set", async (t) => {
  process.env.API_KEY = "secret";
  t.after(() => { process.env.API_KEY = ""; });
  for (const path of ["/api/students", "/students", "/api/courses", "/courses"]) {
    assert.equal((await call("GET", path)).status, 401);
    assert.equal((await call("GET", path, undefined, { "x-api-key": "wrong" })).status, 401);
    assert.equal((await call("GET", path, undefined, { "x-api-key": "secret" })).status, 200);
  }
});

test("an older database gets the matric number column and keeps its records", async () => {
  await sequelize.drop();
  await sequelize.query("CREATE TABLE students (id INTEGER PRIMARY KEY AUTOINCREMENT, name VARCHAR(255) NOT NULL, age INTEGER NOT NULL, department VARCHAR(255) NOT NULL, email VARCHAR(255) NOT NULL UNIQUE, createdAt DATETIME NOT NULL, updatedAt DATETIME NOT NULL)");
  await sequelize.query("INSERT INTO students VALUES (1, 'Old Student', 30, 'Law', 'old@example.com', '2025-01-01', '2025-01-01')");
  await connectDB();
  const res = await call("GET", "/api/students");
  assert.equal(res.data[0].name, "Old Student");
  assert.equal(res.data[0].matricNumber, null);
});
