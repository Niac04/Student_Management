import { sequelize } from "../config/db.js";
import Course from "./courseModel.js";
import Student from "./studentModel.js";

// One row per student per course. Rows go when either side is deleted.
const Enrollment = sequelize.define("Enrollment", {}, { timestamps: true, tableName: "enrollments" });

Student.belongsToMany(Course, { through: Enrollment, as: "courses", foreignKey: "studentId", otherKey: "courseId" });
Course.belongsToMany(Student, { through: Enrollment, as: "students", foreignKey: "courseId", otherKey: "studentId" });

export { Course, Enrollment, Student };
