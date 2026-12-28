import type { Employee } from "@nix/shared";
import { officeRoles } from "../components/office/layout";

/** Static public catalogue. Never import database records, owner identity, tasks or credentials here. */
export const publicRoleDescriptions: Record<string, string> = {
  "personal-assistant":
    "Membantu mengatur prioritas, agenda, dan rencana kerja.",
  "lead-researcher":
    "Menelusuri sumber dan menyusun temuan untuk bahan keputusan.",
  "sales-assistant":
    "Membantu menyusun strategi layanan, proposal, dan draf penawaran.",
  "content-creator": "Mengembangkan ide, draf konten, dan rencana komunikasi.",
  "business-analyst":
    "Mengolah informasi menjadi analisis dan langkah kerja yang jelas.",
  "knowledge-manager":
    "Merapikan pengetahuan, dokumentasi, dan hubungan antarcatatan.",
  "personal-development":
    "Membantu merencanakan pembelajaran dan pengembangan keterampilan.",
};

export const publicOfficeData = {
  employees: officeRoles
    .filter(
      (role, index, roles) =>
        roles.findIndex((other) => other.employeeId === role.employeeId) ===
        index,
    )
    .map((role): Employee => ({
      id: role.employeeId!,
      name: role.shortName,
      role: role.title ?? role.shortName,
      description: publicRoleDescriptions[role.id],
      department: role.department,
      status: "UNKNOWN",
      openclawAgentId: null,
      version: "public-demo",
      _count: { tasks: 0 },
    })),
};
