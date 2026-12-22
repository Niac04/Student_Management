import express from "express";
import { addUser, getUsers, resetPassword, updateUser } from "../controllers/userController.js";

const router = express.Router();

router.route("/").get(getUsers).post(addUser);
router.put("/:id", updateUser);
router.post("/:id/reset", resetPassword);

export default router;
