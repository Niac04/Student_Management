import { Attendance, Student } from "../models/index.js";
import { notifyStudent } from "../services/mailService.js";
import toCsv from "../utils/csv.js";
import { result } from "../utils/grades.js";
import HttpError from "../utils/httpError.js";
import listOptions from "../utils/listOptions.js";
import { readId, validate } from "../utils/validateInput.js";

// Express 5 sends errors from async handlers to the error handler by itself.

export async function findStudent(id) {
  const student = await Student.findByPk(readId(id, "student id"));
  if (!student) throw new HttpError(404, "Student not found");
  return student;
}

export async function getStudents(req, res) {
  const { rows, count } = await Student.findAndCountAll(
    listOptions(req.query, { searchIn: ["name", "matricNumber", "department", "email"], filters: ["department"] })
  );
  res.json({ success: true, total: count, data: rows });
}

export async function getStudent(req, res) {
  res.json({ success: true, data: await findStudent(req.params.id) });
}

export async function addStudent(req, res) {
  const student = await Student.create(validate("student", req.body));
  res.status(201).json({ success: true, data: student });
  notifyStudent(student, "created");
}

export async function updateStudent(req, res) {
  const student = await findStudent(req.params.id);
  await student.update(validate("student", req.body, { partial: true }));
  res.json({ success: true, data: student });
  notifyStudent(student, "updated");
}

export async function deleteStudent(req, res) {
  const student = await findStudent(req.params.id);
  await student.destroy();
  res.json({ success: true, message: "Student deleted" });
  notifyStudent(student, "deleted");
}

export async function getStudentCourses(req, res) {
  const student = await findStudent(req.params.id);
  const courses = await student.getCourses({ joinTableAttributes: [], order: [["title", "ASC"]] });
  res.json({ success: true, total: courses.length, data: courses });
}

// One student's results and attendance on every course.
export async function getReport(req, res) {
  const student = await findStudent(req.params.id);
  const [courses, marks] = await Promise.all([
    student.getCourses({ order: [["title", "ASC"]] }),
    Attendance.findAll({ where: { studentId: student.id } }),
  ]);
  res.json({
    success: true,
    data: {
      student,
      courses: courses.map((c) => {
        const attendance = { present: 0, late: 0, absent: 0 };
        for (const mark of marks) if (mark.courseId === c.id) attendance[mark.status]++;
        const { caScore, examScore } = c.Enrollment;
        return { id: c.id, code: c.code, title: c.title, instructor: c.instructor, caScore, examScore, ...result(c.Enrollment), attendance };
      }),
    },
  });
}

export async function exportStudents(req, res) {
  const students = await Student.findAll({ order: [["name", "ASC"]] });
  const columns = {
    Name: "name", "Matric number": "matricNumber", Age: "age", Department: "department",
    Email: "email", "Parent's name": "parentName", "Parent's phone": "parentPhone",
  };
  res.attachment("students.csv").type("text/csv").send(toCsv(columns, students));
}
