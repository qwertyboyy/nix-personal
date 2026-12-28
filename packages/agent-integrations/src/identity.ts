import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  randomUUID,
  sign,
} from "node:crypto";
import {
  link,
  lstat,
  mkdir,
  readFile,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

export type DeviceIdentity = {
  version: 1;
  id: string;
  publicKey: string;
  privateKeyPem: string;
};
const failure = () =>
  new Error(
    "Identitas perangkat Nix tidak dapat dibaca atau dibuat. Periksa izin dan integritas file; identitas lama tidak diganti otomatis.",
  );
const missing = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === "ENOENT";
function rawPublicKey(privateKeyPem: string) {
  const key = createPrivateKey(privateKeyPem);
  if (key.asymmetricKeyType !== "ed25519") throw failure();
  const der = createPublicKey(key).export({ format: "der", type: "spki" });
  return der.subarray(-32);
}
export function generateDeviceIdentity(): DeviceIdentity {
  const { privateKey } = generateKeyPairSync("ed25519");
  const privateKeyPem = privateKey
    .export({ format: "pem", type: "pkcs8" })
    .toString();
  const raw = rawPublicKey(privateKeyPem);
  return {
    version: 1,
    id: createHash("sha256").update(raw).digest("hex"),
    publicKey: raw.toString("base64url"),
    privateKeyPem,
  };
}
async function readIdentity(filename: string): Promise<DeviceIdentity> {
  const info = await lstat(filename);
  if (
    !info.isFile() ||
    info.isSymbolicLink() ||
    info.size > 16384 ||
    (process.platform !== "win32" && (info.mode & 0o077) !== 0)
  )
    throw failure();
  const data: unknown = JSON.parse(await readFile(filename, "utf8"));
  if (
    !data ||
    typeof data !== "object" ||
    !("version" in data) ||
    data.version !== 1 ||
    !("privateKeyPem" in data) ||
    typeof data.privateKeyPem !== "string" ||
    !("id" in data) ||
    !("publicKey" in data)
  )
    throw failure();
  const raw = rawPublicKey(data.privateKeyPem);
  if (
    data.id !== createHash("sha256").update(raw).digest("hex") ||
    data.publicKey !== raw.toString("base64url")
  )
    throw failure();
  return {
    version: 1,
    id: data.id as string,
    publicKey: data.publicKey as string,
    privateKeyPem: data.privateKeyPem,
  };
}
export async function loadOrCreateDeviceIdentity(
  filename: string,
): Promise<DeviceIdentity> {
  try {
    try {
      return await readIdentity(filename);
    } catch (error) {
      if (!missing(error)) throw error;
    }
    await mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
    const temporary = `${filename}.${randomUUID()}.tmp`;
    try {
      await writeFile(
        temporary,
        `${JSON.stringify(generateDeviceIdentity())}\n`,
        { flag: "wx", mode: 0o600 },
      );
      // Atomic publish: concurrent CLI/backend checks keep the first identity.
      try {
        await link(temporary, filename);
      } catch (error) {
        if (!(
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "EEXIST"
        ))
          throw error;
      }
    } finally {
      await unlink(temporary).catch(() => undefined);
    }
    return await readIdentity(filename);
  } catch {
    throw failure();
  }
}

export function createDeviceProof(
  identity: DeviceIdentity,
  input: {
    clientId: string;
    clientMode: string;
    platform: string;
    scopes: string[];
    token?: string;
    nonce: string;
    signedAt: number;
  },
) {
  // OpenClaw v3 device proof binds identity, role, requested scopes, secret,
  // server challenge time/nonce and platform. The private key stays local.
  const platform = input.platform
    .trim()
    .replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  const payload = [
    "v3",
    identity.id,
    input.clientId,
    input.clientMode,
    "operator",
    input.scopes.join(","),
    String(input.signedAt),
    input.token ?? "",
    input.nonce,
    platform,
    "",
  ].join("|");
  return {
    id: identity.id,
    publicKey: identity.publicKey,
    signature: sign(
      null,
      Buffer.from(payload, "utf8"),
      identity.privateKeyPem,
    ).toString("base64url"),
    signedAt: input.signedAt,
    nonce: input.nonce,
  };
}
