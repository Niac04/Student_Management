// Attendance and scores: the things a teacher fills in for a course.
import { sequelize } from "../config/db.js";
import { requireCourseAccess } from "../middleware/authMiddleware.js";
import { Attendance, Enrollment } from "../models/index.js";
import { MAX_CA, MAX_EXAM, result } from "../utils/grades.js";
import HttpError from "../utils/httpError.js";
import { findCourse } from "./courseController.js";

const STATUSES = ["present", "late", "absent"];

function readDate(value) {
  const real = typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
  if (!real) throw new HttpError(400, "Choose a valid date");
  // One day of slack, because the server and the school may be in different time zones.
  if (Date.parse(value) > Date.now() + 24 * 3600 * 1000) throw new HttpError(400, "Attendance cannot be marked for a future date");
  return value;
}

const onCourse = (course) => course.getStudents({ order: [["name", "ASC"], ["id", "ASC"]] });

// Every record must be for a different student who is on the course.
function readRecords(body, students) {
  const records = body?.records;
  if (!Array.isArray(records) || !records.length) throw new HttpError(400, "There is nothing to save");
  const allowed = new Set(students.map((s) => s.id));
  for (const record of records) {
    if (!allowed.delete(record?.studentId)) throw new HttpError(400, "One of these students is not on this course. Reload and try again");
  }
  return records;
}

export async function getAttendance(req, res) {
  const course = await findCourse(req.params.id);
  requireCourseAccess(req.user, course);
  const date = readDate(req.query.date);
  const [students, marks] = await Promise.all([
    onCourse(course),
    Attendance.findAll({ where: { courseId: course.id, date } }),
  ]);
  const statuses = new Map(marks.map((m) => [m.studentId, m.status]));
  res.json({
    success: true,
    data: students.map((s) => ({ studentId: s.id, name: s.name, matricNumber: s.matricNumber, status: statuses.get(s.id) ?? null })),
  });
}

export async function saveAttendance(req, res) {
  const course = await findCourse(req.params.id);
  requireCourseAccess(req.user, course);
  const date = readDate(req.body?.date);
  const records = readRecords(req.body, await onCourse(course));
  if (records.some((r) => r.status !== null && !STATUSES.includes(r.status))) {
    throw new HttpError(400, "Mark each student present, late or absent");
  }
  await sequelize.transaction(async (transaction) => {
    for (const { studentId, status } of records) {
      const key = { courseId: course.id, studentId, date };
      if (status) await Attendance.upsert({ ...key, status }, { transaction });
      else await Attendance.destroy({ where: key, transaction });
    }
  });
  res.json({ success: true, message: "Attendance saved" });
}

export async function getScores(req, res) {
  const course = await findCourse(req.params.id);
  requireCourseAccess(req.user, course);
  const students = await onCourse(course);
  res.json({
    success: true,
    limits: { ca: MAX_CA, exam: MAX_EXAM },
    data: students.map((s) => ({
      studentId: s.id, name: s.name, matricNumber: s.matricNumber,
      caScore: s.Enrollment.caScore, examScore: s.Enrollment.examScore, ...result(s.Enrollment),
    })),
  });
}

export async function saveScores(req, res) {
  const course = await findCourse(req.params.id);
  requireCourseAccess(req.user, course);
  const students = await onCourse(course);
  const records = readRecords(req.body, students);
  const names = new Map(students.map((s) => [s.id, s.name]));
  for (const record of records) {
    for (const [field, label, max] of [["caScore", "CA", MAX_CA], ["examScore", "exam", MAX_EXAM]]) {
      const score = record[field];
      if (score !== null && !(typeof score === "number" && score >= 0 && score <= max)) {
        throw new HttpError(400, `The ${label} score for ${names.get(record.studentId)} must be from 0 to ${max}`);
      }
    }
  }
  await sequelize.transaction(async (transaction) => {
    for (const { studentId, caScore, examScore } of records) {
      await Enrollment.update({ caScore, examScore }, { where: { courseId: course.id, studentId }, transaction });
    }
  });
  res.json({ success: true, message: "Scores saved" });
}
