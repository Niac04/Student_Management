import { Setting, User } from "../models/index.js";
import { COOKIE, readToken } from "../middleware/authMiddleware.js";
import {
  SESSION_HOURS, checkPassword, endAllSessions, endSession, finishSetup, guardAttempts, hashPassword,
  isSetupCode, logIn, needsSetup, readNewPassword, startSession,
} from "../services/authService.js";
import HttpError from "../utils/httpError.js";
import { validate } from "../utils/validateInput.js";

const DEFAULTS = { schoolName: "Student Management", colour: "#14432F" };
const cookieOptions = (req) => ({ httpOnly: true, sameSite: "strict", secure: req.secure, path: "/" });

async function giveSession(req, res, user) {
  res.cookie(COOKIE, await startSession(user), { ...cookieOptions(req), maxAge: SESSION_HOURS * 3600 * 1000 });
}

// Everything the page needs to decide what to show first. Open to everyone.
export async function getStatus(req, res) {
  const settings = (await Setting.findByPk(1)) ?? DEFAULTS;
  res.json({
    success: true,
    data: {
      needsSetup: needsSetup(),
      user: req.user,
      school: { schoolName: settings.schoolName, colour: settings.colour },
    },
  });
}

export async function setup(req, res) {
  if (!needsSetup()) throw new HttpError(409, "The admin account already exists. Please log in");
  const succeeded = guardAttempts(req.ip, "setup");
  if (!isSetupCode(req.body?.code)) {
    const message = "That is not the code shown in the terminal";
    throw new HttpError(400, message, { code: message });
  }
  succeeded();
  const details = validate("user", { ...req.body, role: "admin" });
  const passwordHash = await hashPassword(readNewPassword(req.body.password));
  if (!needsSetup()) throw new HttpError(409, "The admin account already exists. Please log in");
  finishSetup();
  const user = await User.create({ ...details, passwordHash });
  await giveSession(req, res, user);
  res.status(201).json({ success: true, data: user });
}

export async function login(req, res) {
  const user = await logIn(req.ip, req.body?.email, req.body?.password);
  await giveSession(req, res, user);
  res.json({ success: true, data: user });
}

export async function logout(req, res) {
  const token = readToken(req);
  if (token) await endSession(token);
  res.clearCookie(COOKIE, cookieOptions(req));
  res.json({ success: true, message: "Logged out" });
}

export async function changePassword(req, res) {
  if (!req.user?.id) throw new HttpError(401, "Please log in");
  const { current, password } = req.body ?? {};
  const succeeded = guardAttempts(req.ip, req.user.email);
  if (typeof current !== "string" || current.length > 200 || !(await checkPassword(current, req.user.passwordHash))) {
    const message = "That is not your current password";
    throw new HttpError(400, message, { current: message });
  }
  succeeded();
  if (readNewPassword(password) === current) {
    const message = "Choose a password you have not just used";
    throw new HttpError(400, message, { password: message });
  }
  await req.user.update({ passwordHash: await hashPassword(password), mustChangePassword: false });
  await endAllSessions(req.user); // logs out every other device
  await giveSession(req, res, req.user);
  res.json({ success: true, data: req.user });
}

export async function updateSettings(req, res) {
  const clean = validate("settings", req.body);
  await Setting.upsert({ id: 1, ...clean });
  res.json({ success: true, data: clean });
}
