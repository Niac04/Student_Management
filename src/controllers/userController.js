import { sequelize } from "../config/db.js";
import { Course, User } from "../models/index.js";
import { endAllSessions, hashPassword, temporaryPassword } from "../services/authService.js";
import HttpError from "../utils/httpError.js";
import listOptions from "../utils/listOptions.js";
import { readId, validate } from "../utils/validateInput.js";

async function findUser(id) {
  const user = await User.findByPk(readId(id, "account id"));
  if (!user) throw new HttpError(404, "Account not found");
  return user;
}

export async function getUsers(req, res) {
  const { rows, count } = await User.findAndCountAll(listOptions(req.query, { searchIn: ["name", "email"] }));
  res.json({ success: true, total: count, data: rows });
}

// The temporary password is returned once and cannot be looked up later.
export async function addUser(req, res) {
  const details = validate("user", req.body);
  const password = temporaryPassword();
  const user = await User.create({ ...details, passwordHash: await hashPassword(password), mustChangePassword: true });
  res.status(201).json({ success: true, data: user, temporaryPassword: password });
}

export async function updateUser(req, res) {
  const user = await findUser(req.params.id);
  const changes = validate("userUpdate", req.body, { partial: true });
  const losesAccess = changes.active === false || (user.role === "admin" && changes.role === "teacher");
  if (user.id === req.user.id && losesAccess) {
    throw new HttpError(400, "You cannot remove your own admin access. Ask another admin");
  }
  await sequelize.transaction(async (transaction) => {
    await user.update(changes, { transaction });
    if (losesAccess && !(await User.count({ where: { role: "admin", active: true }, transaction }))) {
      throw new HttpError(400, "There must always be at least one active admin");
    }
    if (changes.name) {
      await Course.update({ instructor: changes.name }, { where: { teacherId: user.id }, transaction });
    }
  });
  if (losesAccess) await endAllSessions(user);
  res.json({ success: true, data: user });
}

export async function resetPassword(req, res) {
  const user = await findUser(req.params.id);
  if (user.id === req.user.id) throw new HttpError(400, "Use Change password for your own account");
  const password = temporaryPassword();
  await user.update({ passwordHash: await hashPassword(password), mustChangePassword: true });
  await endAllSessions(user);
  res.json({ success: true, data: user, temporaryPassword: password });
}
