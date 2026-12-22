import { requireCourseAccess } from "../middleware/authMiddleware.js";
import { Course, Enrollment, User } from "../models/index.js";
import HttpError from "../utils/httpError.js";
import listOptions from "../utils/listOptions.js";
import { readId, validate } from "../utils/validateInput.js";
import { findStudent } from "./studentController.js";

export async function findCourse(id) {
  const course = await Course.findByPk(readId(id, "course id"));
  if (!course) throw new HttpError(404, "Course not found");
  return course;
}

// Choosing a teacher's account also fills in the instructor's name.
async function readCourse(body, options) {
  let details = body;
  if (Number.isSafeInteger(body?.teacherId)) {
    const teacher = await User.findOne({ where: { id: body.teacherId, active: true } });
    if (!teacher) throw new HttpError(400, "Please check the details you entered", { teacherId: "Choose from the list" });
    details = { ...body, instructor: teacher.name };
  }
  return validate("course", details, options);
}

export async function getCourses(req, res) {
  const options = listOptions(req.query, { searchIn: ["title", "code", "instructor"] });
  if (req.query.mine === "1") options.where.teacherId = req.user.id;
  const { rows, count } = await Course.findAndCountAll(options);
  res.json({ success: true, total: count, data: rows });
}

export async function getCourse(req, res) {
  res.json({ success: true, data: await findCourse(req.params.id) });
}

export async function addCourse(req, res) {
  res.status(201).json({ success: true, data: await Course.create(await readCourse(req.body)) });
}

export async function updateCourse(req, res) {
  const course = await findCourse(req.params.id);
  await course.update(await readCourse(req.body, { partial: true }));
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
  requireCourseAccess(req.user, course);
  const student = await findStudent(req.params.studentId);
  if (await course.hasStudent(student)) throw new HttpError(409, "Student is already on this course");
  await course.addStudent(student);
  res.status(201).json({ success: true, message: `${student.name} joined ${course.title}` });
}

export async function unenrollStudent(req, res) {
  const course = await findCourse(req.params.courseId);
  requireCourseAccess(req.user, course);
  const student = await findStudent(req.params.studentId);
  const place = await Enrollment.findOne({ where: { courseId: course.id, studentId: student.id } });
  if (!place) throw new HttpError(404, "Student is not on this course");
  if (place.caScore !== null || place.examScore !== null) {
    throw new HttpError(409, `${student.name} already has scores on ${course.title}. Clear the scores first`);
  }
  await place.destroy();
  res.json({ success: true, message: `${student.name} left ${course.title}` });
}
