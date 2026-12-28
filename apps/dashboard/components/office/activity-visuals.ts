import type { WorkspaceSnapshot } from "@nix/shared";
import { stationActivity, stationsForEmployees } from "./layout";

export type AvatarActivity =
  "working" | "thinking" | "presenting" | "listening" | "reporting" | "neutral";

/** One report presenter at a time. Never interrupt a live run or briefing. */
export function reportingStation(
  snapshot: Pick<WorkspaceSnapshot, "employees" | "office">,
) {
  if (snapshot.office?.meetings.some((m) => m.live)) return null;
  const stations = stationsForEmployees(snapshot.employees);
  for (const report of snapshot.office?.reports ?? []) {
    const station = stations.find(
      (s) =>
        s.employeeId === report.employeeId &&
        (s.command ?? s.id) === report.roleKey,
    );
    if (!station) continue;
    const activity = stationActivity(station, snapshot);
    if (
      ["WORKING", "THINKING", "OFFLINE"].includes(activity.status) ||
      (activity.task &&
        ["RUNNING", "DISPATCHING", "SCHEDULED", "QUEUED"].includes(
          activity.task.executionState,
        ))
    )
      continue;
    return { station, report };
  }
  return null;
}

export function visualActivity(status: string): AvatarActivity {
  return status === "THINKING"
    ? "thinking"
    : status === "WORKING"
      ? "working"
      : "neutral";
}

export const activityLabels: Record<AvatarActivity, string> = {
  working: "Mengolah tugas",
  thinking: "Berpikir",
  presenting: "Menyusun briefing",
  listening: "Perspektif briefing",
  reporting: "Membawa laporan",
  neutral: "",
};
