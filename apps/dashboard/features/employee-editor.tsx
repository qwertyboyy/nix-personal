"use client";
import { useState, type FormEvent } from "react";
import { Pencil, LoaderCircle } from "lucide-react";
import type { Employee } from "@nix/shared";
import { api } from "./api";

export function EmployeeEditor({
  employee,
  onChanged,
}: {
  employee: Employee;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      await api(`/employees/${employee.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: data.get("name"),
          role: data.get("role"),
          department: data.get("department"),
          description: data.get("description"),
          expectedVersion: employee.version,
        }),
      });
      await onChanged();
      setEditing(false);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Profil gagal disimpan.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!editing)
    return (
      <button
        className="button secondary edit-profile-button"
        onClick={() => setEditing(true)}
      >
        <Pencil size={14} />
        Edit profil
      </button>
    );
  return (
    <form className="task-form employee-edit-form" onSubmit={save}>
      <p className="muted">
        Atur profil dan tanggung jawab employee di workspace.
      </p>
      <label>
        Nama employee
        <input
          name="name"
          defaultValue={employee.name}
          minLength={2}
          maxLength={80}
          required
        />
      </label>
      <label>
        Jabatan
        <input
          name="role"
          defaultValue={employee.role}
          minLength={2}
          maxLength={80}
          required
        />
      </label>
      <label>
        Departemen
        <select name="department" defaultValue={employee.department}>
          {[
            "Personal",
            "Executive",
            "Research",
            "Sales",
            "Creative",
            "Analysis",
          ].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>
        Tanggung jawab
        <textarea
          name="description"
          defaultValue={employee.description}
          rows={4}
          minLength={10}
          maxLength={2000}
          required
        />
      </label>
      {error && (
        <div className="form-error" role="alert">
          {error}
          <button
            className="text-button"
            type="button"
            onClick={() => void onChanged()}
          >
            Muat ulang profil
          </button>
        </div>
      )}
      <div className="modal-actions">
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={() => setEditing(false)}
        >
          Batal edit
        </button>
        <button className="button primary" disabled={busy}>
          {busy && <LoaderCircle size={15} className="spin" />}Simpan profil
        </button>
      </div>
    </form>
  );
}
