// Read-only deployment inventory. Never print raw config, environment or unit commands.
import { execFileSync } from "node:child_process";
import { readFile, readdir, access, readlink } from "node:fs/promises";
import { createServer, connect } from "node:net";
import { hostname, homedir, userInfo } from "node:os";
import path from "node:path";
import { pathToFileURL, URL } from "node:url";

function run(command, args, timeout = 15000) {
  try {
    return {
      ok: true,
      text: execFileSync(command, args, {
        encoding: "utf8",
        timeout,
        maxBuffer: 2 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      }).trim(),
    };
  } catch {
    return { ok: false, text: "" };
  }
}
const read = (filename) => readFile(filename, "utf8").catch(() => null);
const exists = (filename) =>
  access(filename).then(
    () => true,
    () => false,
  );
const unquote = (value) => value.trim().replace(/^['"]|['"]$/g, "");
export function safeTarget(value) {
  const target = unquote(value.split(/\s+#/)[0]);
  if (/^http_status:\d{3}$/.test(target)) return target;
  try {
    const url = new URL(target);
    if (!["http:", "https:", "ssh:", "tcp:"].includes(url.protocol))
      return "[unsupported target]";
    return `${url.protocol}//${url.host}/`;
  } catch {
    return "[unsupported target]";
  }
}
export function apacheRoutes(text) {
  const result = [];
  for (const original of text.split(/\r?\n/)) {
    const line = original.trim();
    if (line.startsWith("#")) continue;
    const name = line.match(
      /^(ServerName|ServerAlias)\s+([a-zA-Z0-9.*_:-]+)(?:\s|$)/i,
    );
    if (name) result.push({ directive: name[1], value: name[2] });
    const proxy = line.match(
      /^(ProxyPass|ProxyPassReverse)\s+(\/[^\s]*)\s+(\S+)/i,
    );
    if (proxy)
      result.push({
        directive: proxy[1],
        mount: proxy[2] === "/" ? "/" : "[custom mount]",
        target: safeTarget(proxy[3]),
      });
    const host = line.match(/^<VirtualHost\s+([a-zA-Z0-9.*:[\] _-]+)>/i);
    if (host) result.push({ directive: "VirtualHost", value: host[1] });
  }
  return result;
}
export function tunnelRoutes(text) {
  const result = [];
  let current = {};
  for (const original of text.split(/\r?\n/)) {
    const line = original.trim();
    if (line.startsWith("#")) continue;
    const hostname = line.match(
      /^(?:-\s*)?hostname:\s*['"]?([a-zA-Z0-9.*_-]+)['"]?\s*(?:#.*)?$/,
    );
    if (hostname) {
      if (Object.keys(current).length) result.push(current);
      current = { hostname: hostname[1] };
    }
    const service = line.match(/^(-\s*)?service:\s*(.+)$/);
    if (service) {
      if (service[1] && Object.keys(current).length) {
        result.push(current);
        current = {};
      }
      current.service = safeTarget(service[2]);
    }
    const hostHeader = line.match(
      /^httpHostHeader:\s*['"]?([a-zA-Z0-9._:-]+)['"]?\s*(?:#.*)?$/,
    );
    if (hostHeader) current.httpHostHeader = hostHeader[1];
  }
  if (Object.keys(current).length) result.push(current);
  return result;
}
export function portAvailable(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}
function gatewayListening() {
  return new Promise((resolve) => {
    const socket = connect({ host: "127.0.0.1", port: 18789 });
    let done = false;
    const end = (value) => {
      if (done) return;
      done = true;
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(1500, () => end(false));
    socket.once("connect", () => end(true));
    socket.once("error", () => end(false));
  });
}
function json(result) {
  try {
    return result.ok ? JSON.parse(result.text) : null;
  } catch {
    return null;
  }
}
const boolean = (value) => (typeof value === "boolean" ? value : null);

export async function preflight() {
  if (process.platform !== "linux")
    throw new Error("Run deploy/preflight.mjs inside the Ubuntu SSH terminal.");
  if (process.getuid?.() === 0)
    throw new Error(
      "Run as the normal deployment user, not root/sudo; OpenClaw must use its existing user profile.",
    );
  const user = userInfo();
  const home = homedir();
  const major = Number(process.versions.node.split(".")[0]);
  const minor = Number(process.versions.node.split(".")[1]);
  const report = {
    schemaVersion: 1,
    inspectedAt: new Date().toISOString(),
    readOnly: true,
    host: hostname(),
    user: user.username,
    platform: process.arch,
    node: {
      version: process.version,
      executable: process.execPath,
      supported: (major === 22 && minor >= 13) || major === 24,
    },
    npm: run("npm", ["--version"]).text || null,
  };
  const os = await read("/etc/os-release");
  report.os = os?.match(/^PRETTY_NAME="?([^"\n]+)"?$/m)?.[1] ?? "unknown";
  const memory = await read("/proc/meminfo");
  report.buildMemoryAvailableMiB = memory
    ? Math.floor(
        Number(memory.match(/^MemAvailable:\s+(\d+)/m)?.[1] ?? 0) / 1024,
      )
    : null;
  const pairs = [
    [3100, 4100],
    [3200, 4200],
    [3300, 4300],
  ];
  report.portCandidates = await Promise.all(
    pairs.map(async ([dashboard, backend]) => ({
      dashboard,
      backend,
      available:
        (await portAvailable(dashboard)) && (await portAvailable(backend)),
    })),
  );
  const listeners = run("ss", ["-H", "-ltn"]);
  report.listeningPorts = listeners.ok
    ? [
        ...new Set(
          listeners.text
            .split("\n")
            .map((line) =>
              Number(
                line
                  .trim()
                  .split(/\s+/)[3]
                  ?.match(/:(\d+)$/)?.[1],
              ),
            )
            .filter(Boolean),
        ),
      ].sort((a, b) => a - b)
    : null;
  report.linger =
    run("loginctl", [
      "show-user",
      user.username,
      "--property=Linger",
      "--value",
    ]).text || "unknown";
  const root = "/opt/nifserver-ai";
  report.application = {
    directoryExists: await exists(root),
    currentTarget: await readlink(path.join(root, "current")).catch(() => null),
    productionEnvExists: await exists(path.join(root, "shared", ".env")),
    productionDatabaseExists: await exists(
      path.join(root, "shared", "data", "nix.db"),
    ),
    vaultExists: await exists("/opt/nifserver-vault"),
  };
  report.existingNixUnits = Object.fromEntries(
    ["nix-backend.service", "nix-dashboard.service"].map((name) => [
      name,
      run("systemctl", ["--user", "is-active", name]).text ||
        "inactive-or-unknown",
    ]),
  );
  const apacheFiles = await readdir("/etc/apache2/sites-enabled").catch(
    () => [],
  );
  report.apache = {
    active: run("systemctl", ["is-active", "apache2"]).ok,
    sites: [],
  };
  for (const filename of apacheFiles.filter((name) => name.endsWith(".conf"))) {
    const content = await read(
      path.join("/etc/apache2/sites-enabled", filename),
    );
    report.apache.sites.push({
      file: filename,
      readable: content !== null,
      routes: content === null ? [] : apacheRoutes(content),
    });
  }
  const fragment = run("systemctl", [
    "show",
    "cloudflared",
    "--property=FragmentPath",
    "--value",
  ]).text;
  const unit = fragment.startsWith("/") ? await read(fragment) : null;
  const configured = unit?.match(
    /--config(?:=|\s+)["']?(\/[^\s"']+\.ya?ml)/,
  )?.[1];
  const cloudFiles = [
    ...new Set([
      "/etc/cloudflared/config.yml",
      "/etc/cloudflared/config.yaml",
      path.join(home, ".cloudflared/config.yml"),
      ...(configured ? [configured] : []),
    ]),
  ];
  report.cloudflare = {
    active: run("systemctl", ["is-active", "cloudflared"]).ok,
    tokenManagedService:
      unit === null ? null : /--token(?:\s|=)|TUNNEL_TOKEN/.test(unit),
    configs: [],
  };
  for (const filename of cloudFiles) {
    const content = await read(filename);
    if (content !== null)
      report.cloudflare.configs.push({
        file: filename,
        routes: tunnelRoutes(content),
        parseComplete: !/ingress:\s*\[/.test(content),
      });
    else if (await exists(filename))
      report.cloudflare.configs.push({ file: filename, readable: false });
  }
  const cli = (await exists(path.join(home, ".npm-global/bin/openclaw")))
    ? path.join(home, ".npm-global/bin/openclaw")
    : "openclaw";
  const version = run(cli, ["--version"]);
  const gateway = json(run(cli, ["gateway", "status", "--json"], 25000));
  const agents = json(
    run(cli, ["agents", "list", "--bindings", "--json"], 25000),
  );
  const channels = json(
    run(cli, ["channels", "status", "--probe", "--json"], 30000),
  );
  const telegram =
    channels?.channelAccounts?.telegram?.find(
      (account) => account.accountId === "default",
    ) ?? channels?.channels?.telegram;
  const roster = Array.isArray(agents) ? agents : agents?.agents;
  const existingConfigText = await read(
    path.join(home, ".openclaw", "openclaw.json"),
  );
  let existingConfig = null;
  try {
    existingConfig = existingConfigText ? JSON.parse(existingConfigText) : null;
  } catch {
    /* A non-JSON configuration needs a follow-up CLI inspection. */
  }
  const bindHost = gateway?.gateway?.bindHost;
  const bindMode = gateway?.gateway?.bindMode;
  const authMode = existingConfig?.gateway?.auth?.mode;
  report.openclaw = {
    cliVersion: version.text.match(/\b\d{4}\.\d{1,2}\.\d{1,2}\b/)?.[0] ?? null,
    localPort18789Listening: await gatewayListening(),
    rpcOk: boolean(gateway?.rpc?.ok),
    bindLoopback:
      typeof bindHost === "string" || typeof bindMode === "string"
        ? bindMode === "loopback" ||
          bindHost === "127.0.0.1" ||
          bindHost === "::1"
        : null,
    configuredPort: Number.isInteger(existingConfig?.gateway?.port)
      ? existingConfig.gateway.port
      : null,
    configuredAuthMode: ["token", "password", "trusted-proxy", "none"].includes(
      authMode,
    )
      ? authMode
      : null,
    agentIds: Array.isArray(roster)
      ? roster
          .map((agent) => agent.id)
          .filter(
            (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id),
          )
      : null,
    workspaceExists: await exists(path.join(home, ".openclaw", "workspace")),
    configExists: await exists(path.join(home, ".openclaw", "openclaw.json")),
    telegram: {
      statusParsed: Boolean(telegram),
      configured: boolean(telegram?.configured),
      running: boolean(telegram?.running),
      probeOk: boolean(telegram?.probe?.ok),
    },
  };
  report.notes = [
    "No packages installed, no service/config/database changed.",
    "Unavailable fields require follow-up inspection before deployment.",
    "Only sanitized routing/status fields are included; no tokens or full config output.",
  ];
  return report;
}
if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  try {
    console.log(JSON.stringify(await preflight(), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Preflight failed.");
    process.exitCode = 1;
  }
}
