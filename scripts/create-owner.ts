import { input, password } from "@inquirer/prompts";
import { z } from "zod";
import { createDatabase, initializeDatabase } from "@nix/database";
import { hashPassword } from "../apps/backend/src/auth.ts";

const database = createDatabase();
try {
  await initializeDatabase(database);
  if ((await database.user.count()) > 0)
    throw new Error(
      "Akun pemilik sudah ada. Perintah ini tidak mengganti akun atau password.",
    );
  const name = z
    .string()
    .trim()
    .min(1)
    .max(80)
    .parse(await input({ message: "Nama pemilik:" }));
  const email = z
    .email()
    .max(254)
    .parse((await input({ message: "Email:" })).trim().toLowerCase());
  const secret = await password({
    message: "Password (12–256 karakter):",
    mask: "*",
  });
  if (secret !== (await password({ message: "Ulangi password:", mask: "*" })))
    throw new Error("Konfirmasi password tidak cocok.");
  const passwordHash = await hashPassword(secret);
  await database.$transaction(async (transaction) => {
    if ((await transaction.user.count()) > 0)
      throw new Error("Akun pemilik sudah ada.");
    await transaction.user.create({ data: { name, email, passwordHash } });
    await transaction.activityLog.create({
      data: {
        activityType: "OWNER_CREATED",
        details: "Akun pemilik dibuat melalui CLI lokal.",
      },
    });
  });
  console.log("Akun pemilik berhasil dibuat. Silakan masuk melalui dashboard.");
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Pembuatan akun gagal.",
  );
  process.exitCode = 1;
} finally {
  await database.$disconnect();
}
