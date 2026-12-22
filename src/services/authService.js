import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Op } from "sequelize";
import { Session, User } from "../models/index.js";
import HttpError from "../utils/httpError.js";

const derive = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const SESSION_HOURS = 12;

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
export const sameText = (a, b) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

// --- Passwords ---
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password.normalize("NFKC"), salt, 32, COST);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function checkPassword(password, stored) {
  const [salt, key] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  return timingSafeEqual(await derive(password.normalize("NFKC"), salt, 32, COST), key);
}

export function readNewPassword(value) {
  if (typeof value !== "string" || value.length < 10 || value.length > 200) {
    const message = "Use at least 10 characters. A few random words works well";
    throw new HttpError(400, message, { password: message });
  }
  return value;
}

// Easy to read out loud: no 0, 1, I, L or O.
export function temporaryPassword() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join("");
}

// Checked when the email is unknown, so both cases take the same time.
const decoy = hashPassword(randomBytes(16).toString("hex"));

// --- Slowing down password guessing ---
const WINDOW = 15 * 60 * 1000;
const failures = new Map();

function recentFailures(key) {
  const entry = failures.get(key);
  if (entry && entry.until < Date.now()) failures.delete(key);
  return failures.get(key)?.count ?? 0;
}

function recordFailure(key) {
  if (failures.size > 10_000) {
    for (const [k, entry] of failures) if (entry.until < Date.now()) failures.delete(k);
  }
  failures.set(key, { count: recentFailures(key) + 1, until: Date.now() + WINDOW });
}

export function guardAttempts(ip, name) {
  const keys = [[`${ip} ${name}`, 5], [ip, 30]];
  if (keys.some(([key, limit]) => recentFailures(key) >= limit)) {
    throw new HttpError(429, "Too many wrong attempts. Wait 15 minutes, then try again");
  }
  // Counted before the slow check, so parallel guesses cannot slip through.
  keys.forEach(([key]) => recordFailure(key));
  return function succeeded() {
    failures.delete(keys[0][0]);
    const byIp = failures.get(ip);
    if (byIp) byIp.count--;
  };
}

export async function logIn(ip, email, password) {
  if (typeof email !== "string" || typeof password !== "string" || password.length > 200) {
    throw new HttpError(400, "Enter your email and password");
  }
  const address = email.trim().toLowerCase();
  const succeeded = guardAttempts(ip, address);
  const user = await User.findOne({ where: { email: address } });
  const correct = await checkPassword(password, user?.passwordHash ?? (await decoy));
  if (!user || !correct || !user.active) throw new HttpError(401, "That email and password do not match an active account");
  succeeded();
  return user;
}

// --- Sessions ---
export async function startSession(user) {
  await Session.destroy({ where: { expiresAt: { [Op.lt]: new Date() } } });
  const token = randomBytes(32).toString("base64url");
  await Session.create({
    tokenHash: sha256(token),
    userId: user.id,
    expiresAt: new Date(Date.now() + SESSION_HOURS * 3600 * 1000),
  });
  return token;
}

export async function findSessionUser(token) {
  const session = await Session.findByPk(sha256(token), { include: "user" });
  if (!session || session.expiresAt < new Date() || !session.user?.active) return null;
  return session.user;
}

export const endSession = (token) => Session.destroy({ where: { tokenHash: sha256(token) } });
export const endAllSessions = (user) => Session.destroy({ where: { userId: user.id } });

// --- First run ---
// Shown only in the terminal, so a stranger cannot claim a new installation.
let setupCode = null;

export async function prepareSetup() {
  setupCode = (await User.count()) ? null : temporaryPassword().slice(0, 8);
  return setupCode;
}
export const needsSetup = () => setupCode !== null;
export const isSetupCode = (code) => needsSetup() && typeof code === "string" && sameText(code.trim().toUpperCase(), setupCode);
export const finishSetup = () => { setupCode = null; };
