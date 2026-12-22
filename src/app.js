import path from "node:path";
import express from "express";
import { updateSettings } from "./controllers/authController.js";
import { identify, requireAdmin, requireLogin, sameSiteOnly } from "./middleware/authMiddleware.js";
import errorHandler from "./middleware/errorHandler.js";
import authRoutes from "./routes/authRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import HttpError from "./utils/httpError.js";

const app = express();
app.disable("x-powered-by");
// Set TRUST_PROXY=1 on a host that puts one proxy in front of the app.
app.set("trust proxy", Number(process.env.TRUST_PROXY) || false);

app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
  });
  next();
});
app.use(express.static(path.join(import.meta.dirname, "..", "public")));
app.use(express.json());

const members = [sameSiteOnly, (req, res, next) => { res.set("Cache-Control", "no-store"); next(); }, identify];
app.use("/api/auth", members, authRoutes);
app.put("/api/settings", members, requireLogin, requireAdmin, updateSettings);
app.use("/api/users", members, requireLogin, requireAdmin, userRoutes);
// The addresses without /api came first and still work.
app.use(["/api/students", "/students"], members, requireLogin, studentRoutes);
app.use(["/api/courses", "/courses"], members, requireLogin, courseRoutes);

app.use((req) => {
  throw new HttpError(404, `Nothing found at ${req.method} ${req.path}`);
});
app.use(errorHandler);

export default app;
