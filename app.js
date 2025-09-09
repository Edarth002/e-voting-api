import express from "express";
import multer from "multer";
import { parse } from "csv-parse/sync"; // ✅ correct import
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";
import { generateToken, requireAuth, requireAdmin } from "./auth.js";
import dotenv from "dotenv";
import cors from "cors";

dotenv.config();

const prisma = new PrismaClient();
const upload = multer({ storage: multer.memoryStorage() });
const app = express();
app.use(express.json());
app.use(
  cors({
    origin: ["http://127.0.0.1:5500", "http://localhost:5500"],
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// CSV parser helper
function parseCSV(buffer) {
  return parse(buffer.toString(), {
    columns: true,
    trim: true,
    skip_empty_lines: true,
  });
}

// --- Register student (set password)
// --- Register student (set password)
app.post("/auth/register", async (req, res) => {
  const { matric, password, name } = req.body;
  if (!matric || !password)
    return res.status(400).json({ error: "matric & password required" });

  const student = await prisma.student.findUnique({ where: { matric } });
  if (!student) return res.status(404).json({ error: "Student not found" });
  if (student.password)
    return res.status(400).json({ error: "Already registered" });

  const hash = await bcrypt.hash(password, 10);

  // ✅ update student first
  const updatedStudent = await prisma.student.update({
    where: { id: student.id },
    data: { password: hash, name: name || student.name },
  });

  // ✅ generate token with updated student (includes isAdmin)
  res.json({ token: generateToken(updatedStudent) });
});

// --- Login
app.post("/auth/login", async (req, res) => {
  const { matric, password } = req.body;
  const student = await prisma.student.findUnique({ where: { matric } });
  if (!student || !student.password)
    return res.status(400).json({ error: "Invalid credentials" });

  const ok = await bcrypt.compare(password, student.password); // ✅ fixed
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });

  res.json({
    token: generateToken(student),
    matric: student.matric,
    name: student.name,
  });
});

// --- Vote (once per category)
app.post("/vote", requireAuth, async (req, res) => {
  const { voteeId } = req.body;
  const votee = await prisma.votee.findUnique({ where: { id: voteeId } });
  if (!votee) return res.status(404).json({ error: "Candidate not found" });

  try {
    await prisma.vote.create({
      data: {
        voterId: req.user.id,
        voteeId: votee.id,
        category: votee.category,
      },
    });

    res.json({ message: `Vote recorded for ${votee.category}` });
  } catch (err) {
    if (err.code === "P2002") {
      // unique constraint failed
      return res
        .status(400)
        .json({ error: `Already voted in category: ${votee.category}` });
    }
    throw err;
  }
});

// --- Get candidates
app.get("/votees", async (_, res) => {
  res.json(await prisma.votee.findMany());
});

// --- Admin: upload students
app.post(
  "/admin/upload/students",
  upload.single("file"),
  requireAuth,
  requireAdmin,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const rows = parseCSV(req.file.buffer);

    for (const row of rows) {
      const matric = row.matric?.trim();
      if (!matric) continue;
      await prisma.student.upsert({
        where: { matric },
        update: { name: row.name || undefined, isAdmin: row.isAdmin === "1" },
        create: {
          matric,
          name: row.name || null,
          isAdmin: row.isAdmin === "1",
        },
      });
    }
    res.json({ message: "Students uploaded" });
  }
);

// --- Admin: upload votees

app.post(
  "/admin/upload/votees",
  upload.single("file"),
  requireAuth,
  requireAdmin,
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    const rows = parseCSV(req.file.buffer);

    for (const row of rows) {
      if (!row.name || !row.category) continue;
      await prisma.votee.create({
        data: {
          name: row.name,
          description: row.description || null,
          category: row.category.trim(),
        },
      });
    }
    res.json({ message: "Votees uploaded" });
  }
);

// --- Admin: view results
app.get("/admin/votes", requireAuth, requireAdmin, async (req, res) => {
  const results = await prisma.vote.groupBy({
    by: ["category", "voteeId"],
    _count: { voteeId: true },
  });

  const mapped = await Promise.all(
    results.map(async (r) => {
      const v = await prisma.votee.findUnique({ where: { id: r.voteeId } });
      return {
        category: r.category,
        votee: v?.name,
        count: r._count.voteeId,
      };
    })
  );

  res.json(mapped);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`Server running on http://localhost:${PORT}`)
);
