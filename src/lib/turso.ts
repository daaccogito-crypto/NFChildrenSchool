import { createClient, type Client } from "@libsql/client";

let cachedKey: string | null = null;
let cachedClient: Client | null = null;

export function getTursoClient(): Client | null {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!url) {
    return null;
  }

  const isLocalFile = url.startsWith("file:");
  if (!isLocalFile && !authToken) {
    return null;
  }

  const key = `${url}::${authToken ?? ""}`;
  if (cachedClient && cachedKey === key) {
    return cachedClient;
  }

  cachedClient = createClient(isLocalFile ? { url } : { url, authToken });
  cachedKey = key;
  return cachedClient;
}

export function requireTursoClient(): Client {
  const client = getTursoClient();
  if (!client) {
    throw new Error(
      "Banco de dados Turso não configurado. Verifique TURSO_DATABASE_URL e TURSO_AUTH_TOKEN.",
    );
  }
  return client;
}

export function resetTursoClientCache(): void {
  if (cachedClient) {
    cachedClient.close();
  }
  cachedClient = null;
  cachedKey = null;
}
