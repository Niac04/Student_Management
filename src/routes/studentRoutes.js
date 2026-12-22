import express from "express";
import {
  addStudent,
  deleteStudent,
  getStudent,
  getStudentCourses,
  getStudents,
  updateStudent,
} from "../controllers/studentController.js";

const router = express.Router();

router.route("/").get(getStudents).post(addStudent);
router.route("/:id").get(getStudent).put(updateStudent).delete(deleteStudent);
router.get("/:id/courses", getStudentCourses);

export default router;
