import path from "node:path";
import express from "express";
import authMiddleware from "./middleware/authMiddleware.js";
import errorHandler from "./middleware/errorHandler.js";
import courseRoutes from "./routes/courseRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import HttpError from "./utils/httpError.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json());

app.use(express.static(path.join(import.meta.dirname, "..", "public")));

// The addresses without /api came first and still work.
app.use(["/api/students", "/students"], authMiddleware, studentRoutes);
app.use(["/api/courses", "/courses"], authMiddleware, courseRoutes);

app.use((req) => {
  throw new HttpError(404, `Nothing found at ${req.method} ${req.path}`);
});
app.use(errorHandler);

export default app;
