import { Op } from "sequelize";
import HttpError from "./httpError.js";

function wholeNumber(value, name, max = Number.MAX_SAFE_INTEGER) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > max) throw new HttpError(400, `Invalid ${name}`);
  return n;
}

/** Turns ?search, ?page, ?limit and exact filters into Sequelize options. */
export default function listOptions(query, { searchIn, filters = [] }) {
  const where = {};
  if (typeof query.search === "string" && query.search.trim()) {
    const like = { [Op.substring]: query.search.trim() };
    where[Op.or] = searchIn.map((field) => ({ [field]: like }));
  }
  for (const field of filters) {
    if (typeof query[field] === "string" && query[field]) where[field] = query[field];
  }
  const options = { where, order: [[searchIn[0], "ASC"], ["id", "ASC"]] };
  if (query.limit !== undefined || query.page !== undefined) {
    options.limit = wholeNumber(query.limit ?? 20, "limit", 100);
    options.offset = (wholeNumber(query.page ?? 1, "page") - 1) * options.limit;
  }
  return options;
}
