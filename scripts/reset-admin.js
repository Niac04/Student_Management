// For an admin who forgot their password: npm run reset-admin their@email.com
import { connectDB, sequelize } from "../src/config/db.js";
import { User } from "../src/models/index.js";
import { endAllSessions, hashPassword, temporaryPassword } from "../src/services/authService.js";

await connectDB();
const email = process.argv[2]?.trim().toLowerCase();
const user = email && (await User.findOne({ where: { email, role: "admin" } }));
if (user) {
  const password = temporaryPassword();
  await user.update({ passwordHash: await hashPassword(password), mustChangePassword: true, active: true });
  await endAllSessions(user);
  console.log(`Temporary password for ${user.email}: ${password}`);
} else {
  console.log("No admin has that email. Use it like this: npm run reset-admin admin@example.com");
  process.exitCode = 1;
}
await sequelize.close();
