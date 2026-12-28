import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { spawn } from "node:child_process";
import path from "node:path";
import { pathToFileURL, URL } from "node:url";

export async function productionEnvironment(filename, inherited = process.env) {
  const values = parseEnv(await readFile(filename, "utf8"));
  const origin = new URL(values.PUBLIC_APP_URL);
  if (
    values.NODE_ENV !== "production" ||
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  )
    throw new Error(
      "Production environment needs NODE_ENV=production and an HTTPS PUBLIC_APP_URL origin.",
    );
  for (const key of ["PORT", "BACKEND_PORT"])
    if (
      !/^\d+$/.test(values[key] ?? "") ||
      Number(values[key]) < 1024 ||
      Number(values[key]) > 65535
    )
      throw new Error("Production application ports must be 1024–65535.");
  if (
    Number(values.PORT) === Number(values.BACKEND_PORT) ||
    values.BACKEND_HOST !== "127.0.0.1"
  )
    throw new Error("Use separate ports and a loopback backend.");
  if (values.BACKEND_INTERNAL_URL !== `http://127.0.0.1:${values.BACKEND_PORT}`)
    throw new Error(
      "Backend rewrite target must match the selected loopback backend port.",
    );
  if (!values.DATABASE_URL?.startsWith("file:/"))
    throw new Error(
      "Production DATABASE_URL must use an absolute SQLite filename.",
    );
  return {
    ...inherited,
    ...values,
    NIX_E2E: "0",
    NEXT_TELEMETRY_DISABLED: "1",
  };
}
if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  try {
    const separator = process.argv.indexOf("--");
    if (separator < 3 || !process.argv[separator + 1])
      throw new Error(
        "Usage: node deploy/run-with-env.mjs /absolute/production.env [--heap-mb=768] -- npm <arguments>",
      );
    const environment = await productionEnvironment(
      path.resolve(process.argv[2]),
    );
    const heap = process.argv
      .slice(3, separator)
      .find((arg) => arg.startsWith("--heap-mb="));
    if (heap) {
      const value = Number(heap.slice(10));
      if (!Number.isInteger(value) || value < 256 || value > 2048)
        throw new Error("Heap budget must be 256–2048 MiB.");
      environment.NODE_OPTIONS = `--max-old-space-size=${value}`;
    }
    const child = spawn(
      process.argv[separator + 1],
      process.argv.slice(separator + 2),
      { stdio: "inherit", env: environment, shell: false },
    );
    child.once("error", () => {
      console.error(
        "Production command could not start; credentials were not printed.",
      );
      process.exitCode = 1;
    });
    for (const signal of ["SIGTERM", "SIGINT"])
      process.on(signal, () => child.kill(signal));
    child.once("exit", (code) => {
      process.exitCode = code ?? 1;
    });
  } catch {
    console.error(
      "Production environment/command is invalid. Check the deployment guide; environment contents are not printed.",
    );
    process.exitCode = 1;
  }
}
