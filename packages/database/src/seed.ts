import { pathToFileURL } from "node:url";
import { createDatabase, initializeDatabase, type Database } from "./index.ts";

const employees = [
  {
    id: "personal-assistant",
    name: "Personal Assistant",
    role: "Personal Assistant",
    department: "Personal",
    description: "Mengelola agenda, pengingat, catatan, dan kebutuhan pribadi.",
  },
  {
    id: "lead-researcher",
    name: "Lead Researcher",
    role: "Lead Researcher",
    department: "Research",
    description:
      "Menemukan dan mengualifikasi prospek dari sumber yang diizinkan.",
  },
  {
    id: "sales-assistant",
    name: "Sales Assistant",
    role: "Sales Assistant",
    department: "Sales",
    description:
      "Menyiapkan penawaran, draft pendekatan, dan tindak lanjut prospek.",
  },
  {
    id: "content-creator",
    name: "Content Creator",
    role: "Content Creator",
    department: "Creative",
    description: "Menyusun ide, tulisan, dan materi pemasaran.",
  },
  {
    id: "business-analyst",
    name: "Business Analyst",
    role: "Business Analyst",
    department: "Research",
    description: "Menganalisis pasar, kompetitor, dan peluang bisnis.",
  },
];

export async function seedEmployees(database: Database) {
  await database.$transaction(
    employees.map((employee) =>
      database.agent.upsert({
        where: { id: employee.id },
        update: {},
        create: { ...employee, openclawAgentId: "main", status: "UNKNOWN" },
      }),
    ),
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const database = createDatabase();
  try {
    await initializeDatabase(database);
    await seedEmployees(database);
    console.log(
      "Lima profil employee tersedia. Profil yang sudah ada tidak diubah; tidak ada aktivitas simulasi.",
    );
  } finally {
    await database.$disconnect();
  }
}
