import express from "express";
import { changePassword, getStatus, login, logout, setup } from "../controllers/authController.js";

const router = express.Router();

router.get("/status", getStatus);
router.post("/setup", setup);
router.post("/login", login);
router.post("/logout", logout);
router.put("/password", changePassword);

export default router;
