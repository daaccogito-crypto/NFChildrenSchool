import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  GET as getAlunos,
  POST as createAluno,
} from "../src/app/api/admin/alunos/route";
import {
  GET as getAprovacoes,
  PATCH as patchAprovacoes,
} from "../src/app/api/admin/aprovacoes/route";
import { POST as cadastroAdmin } from "../src/app/api/admin/cadastro/route";
import { POST as loginAdmin } from "../src/app/api/admin/login/route";
import { POST as logoutAdmin } from "../src/app/api/admin/logout/route";
import { GET as getAdminMe } from "../src/app/api/admin/me/route";
import { GET as getRelatorio } from "../src/app/api/admin/relatorio/route";
import { POST as registrarPonto } from "../src/app/api/ponto/route";
import { POST as consultaResponsavel } from "../src/app/api/responsavel/consulta/route";
import { ADMIN_SESSION_COOKIE, hashPassword } from "../src/lib/auth";
import { getRecifeNow } from "../src/lib/datetime";
import { requireTursoClient, resetTursoClientCache } from "../src/lib/turso";

const SCHEMA_STATEMENTS = [
  `CREATE TABLE alunos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    iniciais TEXT NOT NULL,
    tag_uid TEXT UNIQUE NOT NULL,
    chave_acesso TEXT UNIQUE NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE registros_ponto (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    aluno_id INTEGER NOT NULL REFERENCES alunos(id),
    data_registro TEXT NOT NULL,
    hora_registro TEXT NOT NULL,
    tipo_evento TEXT NOT NULL CHECK (tipo_evento IN ('SAIDA_ALMOCO', 'RETORNO_TARDE')),
    criado_em_utc TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE administradores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome_completo TEXT NOT NULL,
    apelido TEXT UNIQUE NOT NULL,
    senha_hash TEXT NOT NULL,
    papel TEXT NOT NULL DEFAULT 'ADMIN' CHECK (papel IN ('ADMIN_PRINCIPAL', 'ADMIN')),
    status TEXT NOT NULL DEFAULT 'PENDENTE' CHECK (status IN ('PENDENTE', 'APROVADO', 'RECUSADO')),
    criado_em TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  "CREATE INDEX idx_alunos_chave ON alunos(chave_acesso)",
  "CREATE INDEX idx_alunos_tag ON alunos(tag_uid)",
  "CREATE INDEX idx_ponto_aluno_data ON registros_ponto(aluno_id, data_registro)",
  "CREATE INDEX idx_ponto_data ON registros_ponto(data_registro)",
];

function jsonRequest(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  return new NextRequest(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Integração das rotas da API com banco libSQL local", () => {
  let tempDir = "";
  let principalCookie = "";
  let regularAdminCookie = "";
  let createdAlunoChave = "";
  const originalEnv = { ...process.env };

  beforeAll(async () => {
    tempDir = mkdtempSync(join(tmpdir(), "tag-api-test-"));
    const dbFile = join(tempDir, "test.db");

    process.env.TURSO_DATABASE_URL = `file:${dbFile}`;
    delete process.env.TURSO_AUTH_TOKEN;
    process.env.ESP32_API_KEY = "chave-secreta-esp32-teste";
    process.env.JWT_SECRET = "segredo-jwt-muito-forte-para-testes-1234";

    resetTursoClientCache();
    const db = requireTursoClient();

    for (const sql of SCHEMA_STATEMENTS) {
      await db.execute(sql);
    }

    const senhaHash = await hashPassword("SenhaForte123");
    await db.execute({
      sql: `
        INSERT INTO administradores (nome_completo, apelido, senha_hash, papel, status)
        VALUES ('Admin Principal Teste', 'admin.principal', ?, 'ADMIN_PRINCIPAL', 'APROVADO')
      `,
      args: [senhaHash],
    });
  });

  afterAll(() => {
    resetTursoClientCache();
    process.env = originalEnv;
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it("cadastra novo admin como PENDENTE e bloqueia login até aprovação (403)", async () => {
    const cadRes = await cadastroAdmin(
      jsonRequest("http://localhost/api/admin/cadastro", "POST", {
        nome_completo: "Maria Secretaria",
        apelido: "maria.sec",
        senha: "Password123",
      }),
    );
    expect(cadRes.status).toBe(201);

    const dupRes = await cadastroAdmin(
      jsonRequest("http://localhost/api/admin/cadastro", "POST", {
        nome_completo: "Outra Maria",
        apelido: "maria.sec",
        senha: "Password123",
      }),
    );
    expect(dupRes.status).toBe(409);

    const pendingLoginRes = await loginAdmin(
      jsonRequest("http://localhost/api/admin/login", "POST", {
        apelido: "maria.sec",
        senha: "Password123",
      }),
    );
    expect(pendingLoginRes.status).toBe(403);
  });

  it("autentica ADMIN_PRINCIPAL, lista e aprova admin pendente, e restringe aprovações ao principal", async () => {
    const wrongPassRes = await loginAdmin(
      jsonRequest("http://localhost/api/admin/login", "POST", {
        apelido: "admin.principal",
        senha: "Errada",
      }),
    );
    expect(wrongPassRes.status).toBe(401);

    const loginRes = await loginAdmin(
      jsonRequest("http://localhost/api/admin/login", "POST", {
        apelido: "admin.principal",
        senha: "SenhaForte123",
      }),
    );
    expect(loginRes.status).toBe(200);

    const token = loginRes.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    expect(token).toBeTruthy();
    principalCookie = `${ADMIN_SESSION_COOKIE}=${token}`;

    const meRes = await getAdminMe(
      new NextRequest("http://localhost/api/admin/me", {
        headers: { cookie: principalCookie },
      }),
    );
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as { admin: { papel: string } };
    expect(meJson.admin.papel).toBe("ADMIN_PRINCIPAL");

    const listRes = await getAprovacoes(
      new NextRequest("http://localhost/api/admin/aprovacoes", {
        headers: { cookie: principalCookie },
      }),
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      pendentes: Array<{ id: number; apelido: string }>;
    };
    expect(listJson.pendentes).toHaveLength(1);
    expect(listJson.pendentes[0].apelido).toBe("maria.sec");

    const approveRes = await patchAprovacoes(
      jsonRequest(
        "http://localhost/api/admin/aprovacoes",
        "PATCH",
        { id: listJson.pendentes[0].id, status: "APROVADO" },
        { cookie: principalCookie },
      ),
    );
    expect(approveRes.status).toBe(200);

    // Agora maria.sec consegue logar, mas NÃO pode acessar /api/admin/aprovacoes
    const mariaLoginRes = await loginAdmin(
      jsonRequest("http://localhost/api/admin/login", "POST", {
        apelido: "maria.sec",
        senha: "Password123",
      }),
    );
    expect(mariaLoginRes.status).toBe(200);
    const mariaToken = mariaLoginRes.cookies.get(ADMIN_SESSION_COOKIE)?.value;
    regularAdminCookie = `${ADMIN_SESSION_COOKIE}=${mariaToken}`;

    const forbiddenRes = await getAprovacoes(
      new NextRequest("http://localhost/api/admin/aprovacoes", {
        headers: { cookie: regularAdminCookie },
      }),
    );
    expect(forbiddenRes.status).toBe(403);
  });

  it("cadastra aluno anonimizado com chave segura e bloqueia Tag UID duplicado", async () => {
    const createRes = await createAluno(
      jsonRequest(
        "http://localhost/api/admin/alunos",
        "POST",
        { iniciais: "J.P.S. (2ºA)", tag_uid: "a4f1902b" },
        { cookie: regularAdminCookie },
      ),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      aluno: { iniciais: string; tag_uid: string; chave_acesso: string };
    };
    expect(created.aluno.iniciais).toBe("J.P.S. (2ºA)");
    expect(created.aluno.tag_uid).toBe("A4F1902B");
    expect(created.aluno.chave_acesso).toMatch(/^ESC-/);
    createdAlunoChave = created.aluno.chave_acesso;

    const dupTagRes = await createAluno(
      jsonRequest(
        "http://localhost/api/admin/alunos",
        "POST",
        { iniciais: "M.A.B. (1ºB)", tag_uid: "A4F1902B" },
        { cookie: regularAdminCookie },
      ),
    );
    expect(dupTagRes.status).toBe(409);

    const listAlunosRes = await getAlunos(
      new NextRequest("http://localhost/api/admin/alunos", {
        headers: { cookie: regularAdminCookie },
      }),
    );
    expect(listAlunosRes.status).toBe(200);
    const listAlunos = (await listAlunosRes.json()) as {
      alunos: Array<{ tag_uid: string }>;
    };
    expect(listAlunos.alunos.some((a) => a.tag_uid === "A4F1902B")).toBe(true);
  });

  it("registra ponto com X-API-Key, bloqueia duplicidade em 3 min (429) e alterna SAIDA_ALMOCO -> RETORNO_TARDE", async () => {
    const badKeyRes = await registrarPonto(
      jsonRequest(
        "http://localhost/api/ponto",
        "POST",
        { tag_uid: "A4F1902B" },
        { "x-api-key": "chave-errada" },
      ),
    );
    expect(badKeyRes.status).toBe(401);

    const notFoundRes = await registrarPonto(
      jsonRequest(
        "http://localhost/api/ponto",
        "POST",
        { tag_uid: "FFFFFFFF" },
        { "x-api-key": "chave-secreta-esp32-teste" },
      ),
    );
    expect(notFoundRes.status).toBe(404);

    // Primeira batida do dia => SAIDA_ALMOCO
    const firstTap = await registrarPonto(
      jsonRequest(
        "http://localhost/api/ponto",
        "POST",
        { tag_uid: "A4F1902B" },
        { "x-api-key": "chave-secreta-esp32-teste" },
      ),
    );
    expect(firstTap.status).toBe(201);
    const firstData = (await firstTap.json()) as {
      id: number;
      tipo_evento: string;
    };
    expect(firstData.tipo_evento).toBe("SAIDA_ALMOCO");

    // Batida imediata => 429 (janela de 3 minutos)
    const dupTap = await registrarPonto(
      jsonRequest(
        "http://localhost/api/ponto",
        "POST",
        { tag_uid: "A4F1902B" },
        { "x-api-key": "chave-secreta-esp32-teste" },
      ),
    );
    expect(dupTap.status).toBe(429);

    // Simula que a primeira batida ocorreu há 5 minutos para testar alternância
    const db = requireTursoClient();
    const fiveMinAgoUtc = new Date(Date.now() - 5 * 60 * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
    await db.execute({
      sql: "UPDATE registros_ponto SET criado_em_utc = ? WHERE id = ?",
      args: [fiveMinAgoUtc, firstData.id],
    });

    const secondTap = await registrarPonto(
      jsonRequest(
        "http://localhost/api/ponto",
        "POST",
        { tag_uid: "A4F1902B" },
        { "x-api-key": "chave-secreta-esp32-teste" },
      ),
    );
    expect(secondTap.status).toBe(201);
    const secondData = (await secondTap.json()) as { tipo_evento: string };
    expect(secondData.tipo_evento).toBe("RETORNO_TARDE");
  });

  it("permite consulta do responsável por chave e data, bloqueando chave inválida e data futura", async () => {
    const invalidKeyRes = await consultaResponsavel(
      jsonRequest("http://localhost/api/responsavel/consulta", "POST", {
        chave_acesso: "ESC-0000-00",
      }),
    );
    expect(invalidKeyRes.status).toBe(404);

    const validateRes = await consultaResponsavel(
      jsonRequest("http://localhost/api/responsavel/consulta", "POST", {
        chave_acesso: createdAlunoChave.toLowerCase(),
      }),
    );
    expect(validateRes.status).toBe(200);
    const validateJson = (await validateRes.json()) as {
      aluno_id: number;
      iniciais: string;
    };
    expect(validateJson.iniciais).toBe("J.P.S. (2ºA)");

    const futureRes = await consultaResponsavel(
      jsonRequest("http://localhost/api/responsavel/consulta", "POST", {
        chave_acesso: createdAlunoChave,
        data: "2099-12-31",
      }),
    );
    expect(futureRes.status).toBe(400);

    const todayRecife = getRecifeNow().dataRegistro;
    const dayRes = await consultaResponsavel(
      jsonRequest("http://localhost/api/responsavel/consulta", "POST", {
        chave_acesso: createdAlunoChave,
        data: todayRecife,
      }),
    );
    expect(dayRes.status).toBe(200);
    const dayJson = (await dayRes.json()) as {
      saida_almoco: string | null;
      retorno_tarde: string | null;
    };
    expect(dayJson.saida_almoco).toMatch(/^\d{2}:\d{2}$/);
    expect(dayJson.retorno_tarde).toMatch(/^\d{2}:\d{2}$/);
  });

  it("gera relatório .xlsx autenticado no backend contendo os registros do período", async () => {
    const unauthRes = await getRelatorio(
      new NextRequest(
        "http://localhost/api/admin/relatorio?mes=2026-12&semana=todas",
      ),
    );
    expect(unauthRes.status).toBe(401);

    const todayRecife = getRecifeNow().dataRegistro;
    const currentMes = todayRecife.slice(0, 7);

    const reportRes = await getRelatorio(
      new NextRequest(
        `http://localhost/api/admin/relatorio?mes=${currentMes}&semana=todas`,
        { headers: { cookie: regularAdminCookie } },
      ),
    );
    expect(reportRes.status).toBe(200);
    expect(reportRes.headers.get("content-type")).toContain("spreadsheetml");
    expect(reportRes.headers.get("content-disposition")).toContain(".xlsx");

    const arrayBuf = await reportRes.arrayBuffer();
    const workbook = XLSX.read(Buffer.from(arrayBuf), { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(sheet);

    expect(rows.length).toBe(2);
    expect(rows[0]["Aluno (Iniciais)"]).toBe("J.P.S. (2ºA)");
    expect(rows[0].Evento).toBe("Saída para o almoço");
    expect(rows[1].Evento).toBe("Retorno para a escola");

    const logoutRes = await logoutAdmin();
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.cookies.get(ADMIN_SESSION_COOKIE)?.value).toBe("");
  });
});
