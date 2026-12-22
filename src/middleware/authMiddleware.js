import { createHash, timingSafeEqual } from "node:crypto";

const digest = (text) => createHash("sha256").update(text).digest();

// When API_KEY is set, every request must send it in the x-api-key header.
export default function authMiddleware(req, res, next) {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return next();
  if (timingSafeEqual(digest(req.get("x-api-key") ?? ""), digest(apiKey))) return next();
  res.status(401).json({ success: false, message: "A valid API key is required" });
}
