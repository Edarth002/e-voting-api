import jwt from "jsonwebtoken";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET || "secret";

export function generateToken(student) {
  return jwt.sign(
    { id: student.id, matric: student.matric, isAdmin: student.isAdmin },
    JWT_SECRET,
    { expiresIn: "8h" }
  );
}

export async function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer "))
    return res.status(401).json({ error: "No token" });

  try {
    const token = auth.slice(7);

    // ✅ use jwt.verify directly
    const payload = jwt.verify(token, JWT_SECRET);

    const student = await prisma.student.findUnique({
      where: { id: payload.id },
    });
    if (!student) return res.status(401).json({ error: "Invalid token" });

    // ✅ preserve student info + token payload
    req.user = { ...student, isAdmin: payload.isAdmin };
    next();
  } catch (err) {
    console.error("JWT verify error:", err.message);
    res.status(401).json({ error: "Unauthorized" });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) return res.status(403).json({ error: "Admin only" });
  next();
}

export default { generateToken, requireAuth, requireAdmin };
