import express from "express";
import {
  addCourse,
  deleteCourse,
  enrollStudent,
  getCourse,
  getCourseStudents,
  getCourses,
  unenrollStudent,
  updateCourse,
} from "../controllers/courseController.js";
import { getAttendance, getScores, saveAttendance, saveScores } from "../controllers/registerController.js";
import { requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

router.route("/").get(getCourses).post(requireAdmin, addCourse);
router.route("/:id").get(getCourse).put(requireAdmin, updateCourse).delete(requireAdmin, deleteCourse);
router.get("/:id/students", getCourseStudents);

// These also check that a teacher teaches the course.
router.route("/:id/attendance").get(getAttendance).put(saveAttendance);
router.route("/:id/scores").get(getScores).put(saveScores);
router.route("/:courseId/enroll/:studentId").post(enrollStudent).delete(unenrollStudent);

export default router;
