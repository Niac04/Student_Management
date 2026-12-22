import HttpError from "../utils/httpError.js";

// Express recognises error handlers by their four arguments, so keep `next`.
export default function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, message: err.message, errors: err.errors });
  }
  if (err.name === "SequelizeUniqueConstraintError") {
    const field = err.errors?.[0]?.path ?? "";
    const label = field.includes("matric") ? "Matric number" : field.includes("code") ? "Course code" : "Email";
    return res.status(409).json({ success: false, message: `${label} already exists` });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "The request body is not valid JSON" });
  }
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  console.error(err);
  res.status(500).json({ success: false, message: "Internal Server Error" });
}
