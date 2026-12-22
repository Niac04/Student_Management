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

const router = express.Router();

router.route("/").get(getCourses).post(addCourse);
router.route("/:id").get(getCourse).put(updateCourse).delete(deleteCourse);
router.get("/:id/students", getCourseStudents);
router.route("/:courseId/enroll/:studentId").post(enrollStudent).delete(unenrollStudent);

export default router;
