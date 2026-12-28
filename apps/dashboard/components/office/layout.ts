import {
  nixRoles,
  type Employee,
  type OfficeRoleActivity,
  type WorkspaceSnapshot,
} from "@nix/shared";

export type OfficeRole = {
  id: string;
  shortName: string;
  department: string;
  color: string;
  position: [number, number, number];
  model: string;
  initials: string;
  employeeId?: string;
  command?: string;
  title?: string;
};

export const officeRoles: OfficeRole[] = [
  {
    id: "personal-assistant",
    shortName: "Nix",
    department: "Executive Office",
    color: "#eaa16f",
    position: [-9, 0, -5],
    model: "/models/employees/nix.glb",
    initials: "NX",
  },
  {
    id: "lead-researcher",
    shortName: "Researcher",
    department: "Research",
    color: "#78b7ad",
    position: [-4.4, 0, -5],
    model: "/models/employees/researcher.glb",
    initials: "RE",
  },
  {
    id: "sales-assistant",
    shortName: "Sales",
    department: "Sales",
    color: "#7c9dc8",
    position: [0.2, 0, -5],
    model: "/models/employees/sales.glb",
    initials: "SA",
  },
  {
    id: "content-creator",
    shortName: "Creator",
    department: "Creative",
    color: "#b5a0ce",
    position: [-9, 0, 0],
    model: "/models/employees/creator.glb",
    initials: "CR",
  },
  {
    id: "business-analyst",
    shortName: "Analyst",
    department: "Analysis",
    color: "#b6b783",
    position: [-4.4, 0, 0],
    model: "/models/employees/analyst.glb",
    initials: "AN",
  },
  {
    id: "knowledge-manager",
    shortName: "Knowledge",
    department: "Knowledge Studio",
    color: "#d19a66",
    position: [0.2, 0, 0],
    model: "",
    initials: "KB",
  },
  {
    id: "personal-development",
    shortName: "Growth",
    department: "Learning Studio",
    color: "#82a391",
    position: [-9, 0, 5],
    model: "",
    initials: "GR",
  },
];

for (const role of officeRoles) {
  const command =
    role.id === "knowledge-manager"
      ? "knowledge"
      : role.id === "personal-development"
        ? "growth"
        : nixRoles.find((r) => r.employeeId === role.id)?.command;
  const capability = nixRoles.find((r) => r.command === command);
  role.command = command;
  role.employeeId = capability?.employeeId ?? role.id;
  role.title = capability?.name;
}

export const overviewCamera: [number, number, number] = [31, 30, 36];
export const overviewTarget: [number, number, number] = [4, 0, 0];
export const ceoPosition: [number, number, number] = [17, 0, -1];
export const ceoReportPosition: [number, number, number] = [17, 0.04, 0.6];
export const meetingPosition: [number, number, number] = [7, 0, -1];
export const meetingSeats = [
  {
    position: [4.8, 0.04, -3] as [number, number, number],
    rotation: Math.PI / 2,
  },
  {
    position: [9.2, 0.04, -3] as [number, number, number],
    rotation: -Math.PI / 2,
  },
  {
    position: [4.8, 0.04, -1] as [number, number, number],
    rotation: Math.PI / 2,
  },
  {
    position: [9.2, 0.04, -1] as [number, number, number],
    rotation: -Math.PI / 2,
  },
  {
    position: [4.8, 0.04, 1] as [number, number, number],
    rotation: Math.PI / 2,
  },
  {
    position: [9.2, 0.04, 1] as [number, number, number],
    rotation: -Math.PI / 2,
  },
  { position: [7, 0.04, 3.1] as [number, number, number], rotation: Math.PI },
];

export function stationsForEmployees(employees: Employee[]) {
  const known = officeRoles.filter((r) =>
    employees.some((e) => e.id === r.employeeId),
  );
  return [
    ...known,
    ...employees
      .filter((e) => !known.some((r) => r.employeeId === e.id))
      .map((e, index) => ({
        ...officeRole(e.id),
        id: e.id,
        employeeId: e.id,
        shortName: e.name,
        title: e.role,
        position: [
          -4.4 + (index % 2) * 4.6,
          0,
          5 + Math.floor(index / 2) * 5,
        ] as [number, number, number],
      })),
  ];
}

export function stationActivity(
  station: OfficeRole,
  snapshot: Pick<WorkspaceSnapshot, "employees" | "office">,
): OfficeRoleActivity {
  const evidence = snapshot.office?.roles.find(
    (r) =>
      r.key === (station.command ?? station.id) &&
      r.employeeId === station.employeeId,
  );
  if (evidence) return evidence;
  const employee = snapshot.employees.find((e) => e.id === station.employeeId);
  return {
    key: station.command ?? station.id,
    employeeId: station.employeeId ?? station.id,
    status: employee?.status === "OFFLINE" ? "OFFLINE" : "UNKNOWN",
    queued: 0,
    completed: 0,
    task: null,
  };
}

export function officeRole(id: string) {
  return (
    officeRoles.find((role) => role.id === id) ?? {
      ...officeRoles[0],
      id,
      shortName: id,
      initials: id.slice(0, 2).toUpperCase(),
      command: undefined,
      employeeId: id,
      title: undefined,
    }
  );
}
export const operationalStates: Record<
  string,
  { label: string; color: string }
> = {
  UNKNOWN: { label: "Unknown", color: "#939a9f" },
  OFFLINE: { label: "Offline", color: "#747b85" },
  IDLE: { label: "Idle", color: "#9db99a" },
  WORKING: { label: "Working", color: "#73b8a5" },
  THINKING: { label: "Thinking", color: "#b0a1d3" },
  WAITING_APPROVAL: { label: "Waiting approval", color: "#e5b575" },
  COMPLETED: { label: "Completed", color: "#80be98" },
  ERROR: { label: "Error", color: "#db8f87" },
};
export function stateInfo(status: string) {
  return operationalStates[status] ?? operationalStates.UNKNOWN;
}
export function displayName(id: string, name: string, role: string) {
  return name === role ? officeRole(id).shortName : name;
}
