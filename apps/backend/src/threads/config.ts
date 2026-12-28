export function readThreadsConfig(environment: NodeJS.ProcessEnv) {
  const enabled = environment.THREADS_ENABLED === "1";
  const appId = environment.THREADS_APP_ID?.trim() ?? "";
  const appSecret = environment.THREADS_APP_SECRET?.trim() ?? "";
  const encryptionKey = environment.THREADS_TOKEN_ENCRYPTION_KEY?.trim() ?? "";
  if (
    enabled &&
    (!/^\d{5,40}$/.test(appId) ||
      !appSecret ||
      !/^[a-f\d]{64}$/i.test(encryptionKey))
  )
    throw new Error(
      "Threads requires an app ID, app secret and a 32-byte hex encryption key. Values not printed.",
    );
  return { enabled, appId, appSecret, encryptionKey };
}

export type ThreadsConfig = ReturnType<typeof readThreadsConfig>;
