import { Course } from "../models/index.js";
import HttpError from "../utils/httpError.js";
import listOptions from "../utils/listOptions.js";
import { readId, validate } from "../utils/validateInput.js";
import { findStudent } from "./studentController.js";

async function findCourse(id) {
  const course = await Course.findByPk(readId(id, "course id"));
  if (!course) throw new HttpError(404, "Course not found");
  return course;
}

export async function getCourses(req, res) {
  const { rows, count } = await Course.findAndCountAll(
    listOptions(req.query, { searchIn: ["title", "code", "instructor"] })
  );
  res.json({ success: true, total: count, data: rows });
}

export async function getCourse(req, res) {
  res.json({ success: true, data: await findCourse(req.params.id) });
}

export async function addCourse(req, res) {
  res.status(201).json({ success: true, data: await Course.create(validate("course", req.body)) });
}

export async function updateCourse(req, res) {
  const course = await findCourse(req.params.id);
  await course.update(validate("course", req.body, { partial: true }));
  res.json({ success: true, data: course });
}

export async function deleteCourse(req, res) {
  await (await findCourse(req.params.id)).destroy();
  res.json({ success: true, message: "Course deleted" });
}

export async function getCourseStudents(req, res) {
  const course = await findCourse(req.params.id);
  const students = await course.getStudents({ joinTableAttributes: [], order: [["name", "ASC"]] });
  res.json({ success: true, total: students.length, data: students });
}

export async function enrollStudent(req, res) {
  const course = await findCourse(req.params.courseId);
  const student = await findStudent(req.params.studentId);
  if (await course.hasStudent(student)) throw new HttpError(409, "Student is already on this course");
  await course.addStudent(student);
  res.status(201).json({ success: true, message: `${student.name} joined ${course.title}` });
}

export async function unenrollStudent(req, res) {
  const course = await findCourse(req.params.courseId);
  const student = await findStudent(req.params.studentId);
  if (!(await course.removeStudent(student))) throw new HttpError(404, "Student is not on this course");
  res.json({ success: true, message: `${student.name} left ${course.title}` });
}
