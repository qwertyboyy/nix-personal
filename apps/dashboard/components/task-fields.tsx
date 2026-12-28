"use client";
import { useId } from "react";
import type { Employee, WorkspaceTask } from "@nix/shared";
import { localDateTime, priorityLabels } from "../features/labels";

export function taskInput(data: FormData) {
  const deadline = String(data.get("deadline") ?? "");
  return {
    title: data.get("title"),
    description: data.get("description"),
    assignedAgentId: data.get("employee") || null,
    priority: data.get("priority"),
    deadline: deadline ? new Date(deadline).toISOString() : null,
  };
}
export function TaskFields({
  employees,
  task,
  defaultEmployeeId = "",
}: {
  employees: Employee[];
  task?: WorkspaceTask;
  defaultEmployeeId?: string;
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={`${id}-title`}>Judul tugas</label>
      <input
        id={`${id}-title`}
        name="title"
        placeholder="Apa yang ingin lo kerjakan?"
        minLength={3}
        maxLength={160}
        required
        defaultValue={task?.title}
      />
      <label htmlFor={`${id}-description`}>Deskripsi</label>
      <textarea
        id={`${id}-description`}
        name="description"
        placeholder="Tujuan, konteks, dan hasil yang diharapkan…"
        rows={4}
        maxLength={10000}
        defaultValue={task?.description}
      />
      <label htmlFor={`${id}-employee`}>AI Employee</label>
      <select
        id={`${id}-employee`}
        name="employee"
        defaultValue={task?.assignedAgentId ?? defaultEmployeeId}
      >
        <option value="">Pilih nanti</option>
        {employees.map((employee) => (
          <option key={employee.id} value={employee.id}>
            {employee.name}
          </option>
        ))}
      </select>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${id}-priority`}>Prioritas</label>
          <select
            id={`${id}-priority`}
            name="priority"
            defaultValue={task?.priority ?? "MEDIUM"}
          >
            {Object.entries(priorityLabels).map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-deadline`}>Deadline (opsional)</label>
          <input
            id={`${id}-deadline`}
            name="deadline"
            type="datetime-local"
            defaultValue={localDateTime(task?.deadline ?? null)}
          />
        </div>
      </div>
    </>
  );
}
