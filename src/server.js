import { connectDB, usingMySQL } from "./config/db.js";
import app from "./app.js";

const PORT = process.env.PORT || 5000;

try {
  await connectDB();
} catch (err) {
  console.error("Could not connect to the database:", err.message);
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
  if (!process.env.API_KEY) console.log("API_KEY is not set, so anyone who can reach this address can see and change records.");
});
