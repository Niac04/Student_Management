import express from "express";
import {
  addStudent,
  deleteStudent,
  exportStudents,
  getReport,
  getStudent,
  getStudentCourses,
  getStudents,
  updateStudent,
} from "../controllers/studentController.js";
import { requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

router.route("/").get(getStudents).post(requireAdmin, addStudent);
router.get("/export", requireAdmin, exportStudents);
router.route("/:id").get(getStudent).put(requireAdmin, updateStudent).delete(requireAdmin, deleteStudent);
router.get("/:id/courses", getStudentCourses);
router.get("/:id/report", getReport);

export default router;
