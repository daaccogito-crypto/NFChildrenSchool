import { NextResponse, type NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";
import { requireTursoClient } from "@/lib/turso";

const APELIDO_REGEX = /^[A-Za-z0-9._-]{3,50}$/;

export async function POST(request: NextRequest) {
  let body: { nome_completo?: unknown; apelido?: unknown; senha?: unknown };
  try {
    body = (await request.json()) as {
      nome_completo?: unknown;
      apelido?: unknown;
      senha?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  const nomeCompleto =
    typeof body.nome_completo === "string" ? body.nome_completo.trim() : "";
  const apelido = typeof body.apelido === "string" ? body.apelido.trim() : "";
  const senha = typeof body.senha === "string" ? body.senha : "";

  if (nomeCompleto.length < 3 || nomeCompleto.length > 120) {
    return NextResponse.json(
      { error: "Informe o nome completo (entre 3 e 120 caracteres)." },
      { status: 400 },
    );
  }

  if (!APELIDO_REGEX.test(apelido)) {
    return NextResponse.json(
      {
        error:
          "Apelido inválido. Use de 3 a 50 caracteres (letras, números, ponto, hífen ou underscore).",
      },
      { status: 400 },
    );
  }

  if (senha.length < 6 || senha.length > 128) {
    return NextResponse.json(
      { error: "A senha deve ter entre 6 e 128 caracteres." },
      { status: 400 },
    );
  }

  try {
    const db = requireTursoClient();

    const existing = await db.execute({
      sql: "SELECT id FROM administradores WHERE LOWER(apelido) = LOWER(?) LIMIT 1",
      args: [apelido],
    });

    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "Já existe um administrador cadastrado com este apelido." },
        { status: 409 },
      );
    }

    const senhaHash = await hashPassword(senha);

    await db.execute({
      sql: `
        INSERT INTO administradores (nome_completo, apelido, senha_hash, papel, status)
        VALUES (?, ?, ?, 'ADMIN', 'PENDENTE')
      `,
      args: [nomeCompleto, apelido, senhaHash],
    });

    return NextResponse.json(
      {
        message:
          "Solicitação enviada com sucesso. Seu acesso aguarda liberação do administrador principal.",
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("Erro em POST /api/admin/cadastro:", err);
    return NextResponse.json(
      { error: "Erro interno ao solicitar cadastro." },
      { status: 500 },
    );
  }
}
