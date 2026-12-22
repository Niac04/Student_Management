import HttpError from "./httpError.js";

const text = (label, max = 100) => (value) => {
  if (typeof value !== "string" || !value.trim()) return { error: `${label} is required` };
  if (value.trim().length > max) return { error: `${label} must be ${max} characters or fewer` };
  return { value: value.trim() };
};

const age = (value) =>
  Number.isInteger(value) && value >= 1 && value <= 120
    ? { value }
    : { error: "Age must be a whole number from 1 to 120" };

const email = (value) =>
  typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    ? { value: value.trim().toLowerCase() }
    : { error: "Enter a valid email address" };

// Optional: an empty value clears it.
const matricNumber = (value) => {
  if (value === null || (typeof value === "string" && !value.trim())) return { value: null };
  const result = text("Matric number", 50)(value);
  return result.error ? { error: "Matric number must be text, 50 characters or fewer" } : { value: result.value.toUpperCase() };
};
matricNumber.optional = true;

const code = (value) => {
  const result = text("Course code", 20)(value);
  return result.error ? result : { value: result.value.toUpperCase() };
};

const RULES = {
  student: { name: text("Name"), matricNumber, age, department: text("Department"), email },
  course: { title: text("Title"), code, instructor: text("Instructor") },
};

/**
 * Returns only the known fields, cleaned up, so a request can never set an id
 * or a date. With `partial`, fields that were not sent are left alone.
 */
export function validate(kind, body, { partial = false } = {}) {
  const clean = {};
  const errors = {};
  for (const [field, rule] of Object.entries(RULES[kind])) {
    const value = body?.[field];
    if (value === undefined && (partial || rule.optional)) continue;
    const result = rule(value);
    if (result.error) errors[field] = result.error;
    else clean[field] = result.value;
  }
  if (Object.keys(errors).length) throw new HttpError(400, "Please check the details you entered", errors);
  if (!Object.keys(clean).length) throw new HttpError(400, "Nothing to update");
  return clean;
}

export function readId(value, label = "id") {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, `Invalid ${label}`);
  return id;
}
