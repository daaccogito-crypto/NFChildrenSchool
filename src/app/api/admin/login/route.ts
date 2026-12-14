import { NextResponse, type NextRequest } from "next/server";
import {
  setAdminSessionCookie,
  signAdminToken,
  verifyPassword,
  type AdminRole,
} from "@/lib/auth";
import { requireTursoClient } from "@/lib/turso";

export async function POST(request: NextRequest) {
  let body: { apelido?: unknown; senha?: unknown };
  try {
    body = (await request.json()) as { apelido?: unknown; senha?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  const apelido = typeof body.apelido === "string" ? body.apelido.trim() : "";
  const senha = typeof body.senha === "string" ? body.senha : "";

  if (!apelido || !senha) {
    return NextResponse.json(
      { error: "Informe o apelido e a senha." },
      { status: 400 },
    );
  }

  try {
    const db = requireTursoClient();

    const result = await db.execute({
      sql: `
        SELECT id, nome_completo, apelido, senha_hash, papel, status
        FROM administradores
        WHERE apelido = ?
        LIMIT 1
      `,
      args: [apelido],
    });

    const admin = result.rows[0];
    if (!admin) {
      return NextResponse.json(
        { error: "Apelido ou senha inválidos." },
        { status: 401 },
      );
    }

    const passwordMatches = await verifyPassword(
      senha,
      String(admin.senha_hash),
    );
    if (!passwordMatches) {
      return NextResponse.json(
        { error: "Apelido ou senha inválidos." },
        { status: 401 },
      );
    }

    const status = String(admin.status);
    if (status === "PENDENTE") {
      return NextResponse.json(
        {
          error:
            "Seu cadastro ainda está pendente de aprovação pelo administrador principal.",
        },
        { status: 403 },
      );
    }

    if (status !== "APROVADO") {
      return NextResponse.json(
        { error: "Seu acesso administrativo foi recusado." },
        { status: 403 },
      );
    }

    const session = {
      id: Number(admin.id),
      nome_completo: String(admin.nome_completo),
      apelido: String(admin.apelido),
      papel: String(admin.papel) as AdminRole,
    };

    const token = await signAdminToken(session);
    const response = NextResponse.json({ admin: session });
    setAdminSessionCookie(response, token);

    return response;
  } catch (err) {
    console.error("Erro em POST /api/admin/login:", err);
    return NextResponse.json(
      { error: "Erro interno ao autenticar." },
      { status: 500 },
    );
  }
}
