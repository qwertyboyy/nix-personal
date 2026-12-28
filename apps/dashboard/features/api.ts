export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-Nix-Request": "1",
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new ApiError(
      result?.error ?? "Layanan belum dapat dihubungi. Coba lagi.",
      response.status,
    );
  return result as T;
}
