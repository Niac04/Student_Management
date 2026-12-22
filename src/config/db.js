import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Sequelize } from "sequelize";

dotenv.config({ quiet: true });

const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_FILE } = process.env;

// MySQL when it is configured, otherwise SQLite so the app runs with no setup.
export const usingMySQL = Boolean(DB_HOST || DB_NAME || DB_USER);

function connect() {
  if (usingMySQL) {
    return new Sequelize(DB_NAME || "student_management", DB_USER || "root", DB_PASSWORD || "", {
      host: DB_HOST || "localhost",
      port: Number(DB_PORT) || 3306,
      dialect: "mysql",
      logging: false,
    });
  }
  const storage = DB_FILE || path.join("data", "students.sqlite");
  if (storage !== ":memory:") fs.mkdirSync(path.dirname(storage), { recursive: true });
  return new Sequelize({ dialect: "sqlite", storage, logging: false });
}

export const sequelize = connect();

// Adds columns that newer versions introduced, so older databases keep working.
// Every such column must allow empty values.
async function addMissingColumns() {
  const tables = sequelize.getQueryInterface();
  for (const model of Object.values(sequelize.models)) {
    const table = model.getTableName();
    if (!(await tables.tableExists(table))) continue;
    const existing = await tables.describeTable(table);
    for (const [name, attribute] of Object.entries(model.getAttributes())) {
      if (!existing[name]) await tables.addColumn(table, name, { type: attribute.type, allowNull: true });
    }
  }
}

export async function connectDB() {
  await sequelize.authenticate();
  await addMissingColumns();
  await sequelize.sync();
}
