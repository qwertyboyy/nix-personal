/** A stale working badge is unknown, even if the last persisted run is active. */
export function verifiedEmployee<
  T extends { status: string; statusUpdatedAt?: Date | null },
>(employee: T, now = Date.now()): T {
  if (
    ["WORKING", "THINKING"].includes(employee.status) &&
    (!employee.statusUpdatedAt ||
      now - employee.statusUpdatedAt.getTime() > 60000)
  )
    return { ...employee, status: "UNKNOWN" };
  return employee;
}
