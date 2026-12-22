import { Student } from "../models/index.js";
import { notifyStudent } from "../services/mailService.js";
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
