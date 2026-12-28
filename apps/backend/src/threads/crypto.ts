import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import { WorkspaceError } from "../routes/core.ts";

export function encryptToken(token: string, key: string, ownerId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(Buffer.from(`nix:threads:v1:${ownerId}`));
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function decryptToken(value: string, key: string, ownerId: string) {
  try {
    const [version, iv, tag, ciphertext, extra] = value.split(".");
    if (version !== "v1" || extra || !iv || !tag || !ciphertext)
      throw new Error();
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(key, "hex"),
      Buffer.from(iv, "base64url"),
    );
    decipher.setAAD(Buffer.from(`nix:threads:v1:${ownerId}`));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new WorkspaceError(
      503,
      "Token Threads tidak dapat dibaca. Periksa kunci enkripsi server atau hubungkan ulang akun.",
    );
  }
}

export function verifySignedRequest(value: string, appSecret: string) {
  try {
    const [signature, payload, extra] = value.split(".");
    if (
      extra ||
      !signature ||
      !payload ||
      !/^[\w-]+={0,2}$/.test(signature) ||
      !/^[\w-]+={0,2}$/.test(payload)
    )
      throw new Error();
    const expected = createHmac("sha256", appSecret).update(payload).digest();
    const received = Buffer.from(signature, "base64url");
    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    )
      throw new Error();
    return z
      .object({
        algorithm: z.literal("HMAC-SHA256"),
        user_id: z.string().regex(/^\d{1,40}$/),
      })
      .parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")))
      .user_id;
  } catch {
    throw new WorkspaceError(403, "Signature Meta tidak valid.");
  }
}
