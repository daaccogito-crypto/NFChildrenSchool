import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let serverProcess: ChildProcess | null = null;
let baseUrl = "";

function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (address && typeof address === "object") {
        const { port } = address;
        server.close(() => resolvePort(port));
      } else {
        server.close(() => reject(new Error("Could not allocate a free port")));
      }
    });
    server.on("error", reject);
  });
}

async function waitForServer(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status > 0) return;
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function stopServer(): Promise<void> {
  if (!serverProcess || serverProcess.killed) {
    return Promise.resolve();
  }

  const proc = serverProcess;
  serverProcess = null;

  return new Promise((resolveStop) => {
    const timer = setTimeout(() => {
      try {
        if (proc.pid && process.platform !== "win32") {
          process.kill(-proc.pid, "SIGKILL");
        } else {
          proc.kill("SIGKILL");
        }
      } catch {
        // Process already exited
      }
      resolveStop();
    }, 5_000);

    proc.once("exit", () => {
      clearTimeout(timer);
      resolveStop();
    });

    try {
      if (proc.pid && process.platform !== "win32") {
        process.kill(-proc.pid, "SIGTERM");
      } else {
        proc.kill("SIGTERM");
      }
    } catch {
      clearTimeout(timer);
      resolveStop();
    }
  });
}

describe("Smoke test de produção (Next.js)", () => {
  beforeAll(async () => {
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;
    const nextBin = resolve(
      process.cwd(),
      "node_modules",
      ".bin",
      process.platform === "win32" ? "next.cmd" : "next",
    );

    serverProcess = spawn(
      nextBin,
      ["start", "-H", "127.0.0.1", "-p", String(port)],
      {
        stdio: "ignore",
        detached: process.platform !== "win32",
        env: { ...process.env, NODE_ENV: "production" },
      },
    );

    await waitForServer(baseUrl);
  });

  afterAll(async () => {
    await stopServer();
  });

  it("retorna 200 na home e exibe o título principal", async () => {
    const response = await fetch(`${baseUrl}/`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(html).toContain("Sistema de Controle de Ponto Escolar");
    expect(html).toContain("Acesso Administrador");
    expect(html).toContain("Acesso Individual");
  });

  it("renderiza as páginas /responsavel e /admin com status 200", async () => {
    const respPage = await fetch(`${baseUrl}/responsavel`);
    expect(respPage.status).toBe(200);
    expect(await respPage.text()).toContain("Acesso Individual");

    const adminPage = await fetch(`${baseUrl}/admin`);
    expect(adminPage.status).toBe(200);
    expect(await adminPage.text()).toContain("Acesso Administrador");
  });

  it("redireciona /admin/painel para /admin quando não autenticado", async () => {
    const painelRes = await fetch(`${baseUrl}/admin/painel`, {
      redirect: "manual",
    });
    expect([302, 303, 307, 308]).toContain(painelRes.status);
    expect(painelRes.headers.get("location")).toContain("/admin");
  });

  it("retorna 404 para um endereço inexistente", async () => {
    const response = await fetch(`${baseUrl}/endereco-que-nao-existe`);

    expect(response.status).toBe(404);
  });
});
