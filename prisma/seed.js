// prisma/seed.js
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  // Hash password
  const studentPassword = await bcrypt.hash("password", 10);
  const adminPassword = await bcrypt.hash("admin", 10);

  // Seed Admin (Student with isAdmin = true)
  await prisma.student.upsert({
    where: { matric: "ADMIN001" },
    update: {},
    create: {
      matric: "ADMIN001",
      name: "Admin",
      password: adminPassword,
      hasVoted: false,
      isAdmin: true,
    },
  });

  // Seed Students
  await prisma.student.createMany({
    data: [
      {
        matric: "2021/453001",
        name: "Ezeigwe Chisom",
        password: studentPassword,
        hasVoted: false,
        isAdmin: false,
      },
      {
        matric: "2023/456002",
        name: "Okeke Maryann",
        password: studentPassword,
        hasVoted: false,
        isAdmin: false,
      },
      {
        matric: "2021/356783",
        name: "Tolu Hecter",
        password: studentPassword,
        hasVoted: false,
        isAdmin: false,
      },
    ],
    skipDuplicates: true,
  });
}

main()
  .then(async () => {
    console.log("✅ Seeding completed!");
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("❌ Seeding failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
