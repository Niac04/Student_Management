import { findSessionUser, sameText } from "../services/authService.js";
import HttpError from "../utils/httpError.js";

export const COOKIE = "register_session";

export function readToken(req) {
  const match = (req.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`));
  return match?.[1] ?? null;
}

// Works out who is asking. Scripts may use API_KEY, which counts as an admin.
export async function identify(req, res, next) {
  const key = req.get("x-api-key");
  if (process.env.API_KEY && key && sameText(key, process.env.API_KEY)) {
    req.user = { id: null, name: "API key", role: "admin" };
    return next();
  }
  const token = readToken(req);
  req.user = token ? await findSessionUser(token) : null;
  next();
}

// Another website must not be able to act through a logged in browser.
export function sameSiteOnly(req, res, next) {
  const origin = req.get("origin");
  if (origin && !["GET", "HEAD"].includes(req.method)) {
    const host = URL.canParse(origin) ? new URL(origin).host : "";
    if (host !== req.get("host")) throw new HttpError(403, "Requests from other websites are not allowed");
  }
  next();
}

export function requireLogin(req, res, next) {
  if (!req.user) throw new HttpError(401, "Please log in");
  if (req.user.mustChangePassword) throw new HttpError(403, "Choose your own password first");
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") throw new HttpError(403, "Only an admin can do that");
  next();
}

export function requireCourseAccess(user, course) {
  if (user.role !== "admin" && course.teacherId !== user.id) {
    throw new HttpError(403, "You can only do that on courses you teach");
  }
}
