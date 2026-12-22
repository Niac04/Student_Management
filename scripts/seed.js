// Fills an empty database with made up records: npm run seed
import { connectDB, sequelize } from "../src/config/db.js";
import { Course, Student } from "../src/models/index.js";

await connectDB();

if ((await Student.count()) || (await Course.count())) {
  console.log("The database already has records, so nothing was added.");
} else {
  const courses = await Course.bulkCreate([
    { title: "Introduction to Programming", code: "CSC101", instructor: "Mrs Adeyemi" },
    { title: "Digital Electronics", code: "EEE201", instructor: "Mr Okonkwo" },
    { title: "Robotics Fundamentals", code: "ROB110", instructor: "Dr Bello" },
    { title: "Calculus I", code: "MTH101", instructor: "Dr Eze" },
  ]);
  const people = [
    ["Amina Yusuf", 19, "Computer Science", [0, 3]],
    ["Chidi Nwosu", 21, "Electrical Engineering", [1, 2, 3]],
    ["Folake Adebayo", 20, "Computer Science", [0, 2]],
    ["Ibrahim Musa", 22, "Mechatronics", [1, 2]],
    ["Ngozi Okafor", 18, "Mathematics", [3]],
    ["Tunde Balogun", 20, "Mechatronics", [0, 1, 2]],
    ["Zainab Lawal", 19, "Electrical Engineering", []],
  ];
  for (const [i, [name, age, department, picks]] of people.entries()) {
    const student = await Student.create({
      name, age, department,
      matricNumber: `SMS/26/${String(i + 1).padStart(3, "0")}`,
      email: `${name.toLowerCase().replace(" ", ".")}@example.com`,
    });
    await student.addCourses(picks.map((n) => courses[n]));
  }
  console.log(`Added ${people.length} students and ${courses.length} courses.`);
}
await sequelize.close();
