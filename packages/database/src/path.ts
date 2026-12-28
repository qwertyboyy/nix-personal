import path from "node:path";

export function databasePath(
  url = process.env.DATABASE_URL ?? "file:./data/nix.db",
) {
  if (
    !url.startsWith("file:") ||
    !url.slice(5) ||
    url.includes("?") ||
    url === "file::memory:"
  ) {
    throw new Error(
      "DATABASE_URL must point to a local SQLite file without query parameters.",
    );
  }
  return path.resolve(url.slice(5));
}
