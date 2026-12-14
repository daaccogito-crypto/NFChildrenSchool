import { NextResponse, type NextRequest } from "next/server";
import { generateAccessKey, normalizeTagUid } from "@/lib/access-key";
import { getAdminSessionFromRequest } from "@/lib/auth";
import { requireTursoClient } from "@/lib/turso";

export async function GET(request: NextRequest) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const db = requireTursoClient();
    const result = await db.execute({
      sql: `
        SELECT id, iniciais, tag_uid, chave_acesso, ativo, criado_em
        FROM alunos
        WHERE ativo = 1
        ORDER BY id DESC
        LIMIT 50
      `,
      args: [],
    });

    const alunos = result.rows.map((row) => ({
      id: Number(row.id),
      iniciais: String(row.iniciais),
      tag_uid: String(row.tag_uid),
      chave_acesso: String(row.chave_acesso),
      ativo: Number(row.ativo) === 1,
      criado_em: String(row.criado_em),
    }));

    return NextResponse.json({ alunos });
  } catch (err) {
    console.error("Erro em GET /api/admin/alunos:", err);
    return NextResponse.json(
      { error: "Erro interno ao listar alunos." },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  let body: { iniciais?: unknown; tag_uid?: unknown };
  try {
    body = (await request.json()) as { iniciais?: unknown; tag_uid?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  const iniciais =
    typeof body.iniciais === "string" ? body.iniciais.trim() : "";
  const rawTagUid = typeof body.tag_uid === "string" ? body.tag_uid : "";
  const tagUid = normalizeTagUid(rawTagUid);

  if (iniciais.length < 2 || iniciais.length > 40) {
    return NextResponse.json(
      {
        error:
          "Informe apenas as iniciais e turma do aluno (ex.: J.P.S. (2ºA)).",
      },
      { status: 400 },
    );
  }

  if (tagUid.length < 4 || tagUid.length > 32) {
    return NextResponse.json(
      { error: "Informe um UID de cartão válido (4 a 32 caracteres)." },
      { status: 400 },
    );
  }

  try {
    const db = requireTursoClient();

    const existingTag = await db.execute({
      sql: "SELECT id FROM alunos WHERE tag_uid = ? LIMIT 1",
      args: [tagUid],
    });

    if (existingTag.rows.length > 0) {
      return NextResponse.json(
        { error: "Este UID de cartão já está cadastrado." },
        { status: 409 },
      );
    }

    let chaveAcesso = "";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateAccessKey();
      const existingKey = await db.execute({
        sql: "SELECT id FROM alunos WHERE chave_acesso = ? LIMIT 1",
        args: [candidate],
      });
      if (existingKey.rows.length === 0) {
        chaveAcesso = candidate;
        break;
      }
    }

    if (!chaveAcesso) {
      return NextResponse.json(
        { error: "Não foi possível gerar uma chave de acesso única." },
        { status: 500 },
      );
    }

    const insertResult = await db.execute({
      sql: `
        INSERT INTO alunos (iniciais, tag_uid, chave_acesso, ativo)
        VALUES (?, ?, ?, 1)
      `,
      args: [iniciais, tagUid, chaveAcesso],
    });

    return NextResponse.json(
      {
        aluno: {
          id: Number(insertResult.lastInsertRowid ?? 0),
          iniciais,
          tag_uid: tagUid,
          chave_acesso: chaveAcesso,
          ativo: true,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("Erro em POST /api/admin/alunos:", err);
    return NextResponse.json(
      { error: "Erro interno ao cadastrar aluno." },
      { status: 500 },
    );
  }
}
