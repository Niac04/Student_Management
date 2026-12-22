import { connectDB, usingMySQL } from "./config/db.js";
import app from "./app.js";
import { prepareSetup } from "./services/authService.js";

const PORT = process.env.PORT || 5000;

let setupCode;
try {
  await connectDB();
  setupCode = await prepareSetup();
} catch (err) {
  console.error("Could not open the database:", err.message);
  if (usingMySQL) console.error("Check the DB_ values in your .env file, or remove them to use SQLite.");
  process.exit(1);
}

const server = app.listen(PORT, (err) => {
  if (err) {
    console.error(`Could not start on port ${PORT}:`, err.message);
    process.exit(1);
  }
  console.log(`Student Management is running at http://localhost:${server.address().port}`);
  console.log(`Database: ${usingMySQL ? "MySQL" : "SQLite"}`);
  if (setupCode) console.log(`\nFirst time here? Open the address above and use this setup code: ${setupCode}\n`);
});
