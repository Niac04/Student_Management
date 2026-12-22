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

const optional = (rule) => Object.assign((value) => {
  if (value === null || (typeof value === "string" && !value.trim())) return { value: null };
  return rule(value);
}, { optional: true });

const phone = (value) =>
  typeof value === "string" && /^\+?[\d ]{7,20}$/.test(value.trim())
    ? { value: value.trim().replace(/ +/g, " ") }
    : { error: "Enter a phone number using digits only, for example 0803 123 4567" };

const recordId = (value) =>
  Number.isSafeInteger(value) && value > 0 ? { value } : { error: "Choose from the list" };

const role = (value) =>
  value === "admin" || value === "teacher" ? { value } : { error: "Choose admin or teacher" };

const active = (value) => (typeof value === "boolean" ? { value } : { error: "Choose yes or no" });

// How strongly two colours differ, from 1 to 21 (WCAG contrast ratio).
function contrast(a, b) {
  const [x, y] = [a, b].map((hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  });
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const colour = (value) => {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) return { error: "Choose a colour" };
  if (contrast(value, "#FBF8EF") < 4.5) return { error: "That colour is too light to read the white text on it. Choose a darker one" };
  return { value: value.toUpperCase() };
};

const code = (value) => {
  const result = text("Course code", 20)(value);
  return result.error ? result : { value: result.value.toUpperCase() };
};

const RULES = {
  student: { name: text("Name"), matricNumber, age, department: text("Department"), email, parentName: optional(text("Parent's name")), parentPhone: optional(phone) },
  course: { title: text("Title"), code, instructor: text("Instructor"), teacherId: optional(recordId) },
  user: { name: text("Name"), email, role },
  userUpdate: { name: text("Name"), email, role, active },
  settings: { schoolName: text("School name", 80), colour },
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
