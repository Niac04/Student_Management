import { DataTypes } from "sequelize";
import { sequelize } from "../config/db.js";

const Student = sequelize.define(
  "Student",
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    matricNumber: { type: DataTypes.STRING, allowNull: true },
    name: { type: DataTypes.STRING, allowNull: false },
    age: { type: DataTypes.INTEGER, allowNull: false },
    department: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    parentName: { type: DataTypes.STRING, allowNull: true },
    parentPhone: { type: DataTypes.STRING, allowNull: true },
  },
  {
    timestamps: true,
    tableName: "students",
    indexes: [{ name: "students_matric_number", unique: true, fields: ["matricNumber"] }],
  }
);

export default Student;
