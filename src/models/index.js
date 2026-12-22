import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";
import Course from "./courseModel.js";
import Student from "./studentModel.js";
import User from "./userModel.js";

// One row per student per course, with their scores for that course.
const Enrollment = sequelize.define(
  "Enrollment",
  {
    caScore: { type: DataTypes.FLOAT, allowNull: true },
    examScore: { type: DataTypes.FLOAT, allowNull: true },
  },
  { timestamps: true, tableName: "enrollments" }
);

const Attendance = sequelize.define(
  "Attendance",
  {
    courseId: { type: DataTypes.INTEGER, primaryKey: true },
    studentId: { type: DataTypes.INTEGER, primaryKey: true },
    date: { type: DataTypes.DATEONLY, primaryKey: true },
    status: { type: DataTypes.STRING, allowNull: false },
  },
  { timestamps: true, tableName: "attendance" }
);

const Session = sequelize.define(
  "Session",
  {
    // Only a hash is stored, so a leaked database cannot be used to log in.
    tokenHash: { type: DataTypes.STRING(64), primaryKey: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
  },
  { timestamps: false, tableName: "sessions" }
);

const Setting = sequelize.define(
  "Setting",
  {
    id: { type: DataTypes.INTEGER, primaryKey: true },
    schoolName: { type: DataTypes.STRING, allowNull: false },
    colour: { type: DataTypes.STRING, allowNull: false },
  },
  { timestamps: false, tableName: "settings" }
);

Student.belongsToMany(Course, { through: Enrollment, as: "courses", foreignKey: "studentId", otherKey: "courseId" });
Course.belongsToMany(Student, { through: Enrollment, as: "students", foreignKey: "courseId", otherKey: "studentId" });
for (const [model, key] of [[Course, "courseId"], [Student, "studentId"]]) {
  Attendance.belongsTo(model, { foreignKey: key, onDelete: "CASCADE" });
}
Session.belongsTo(User, { as: "user", foreignKey: "userId", onDelete: "CASCADE" });

export { Attendance, Course, Enrollment, Session, Setting, Student, User };
