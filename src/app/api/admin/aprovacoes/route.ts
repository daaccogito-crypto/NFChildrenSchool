import { NextResponse, type NextRequest } from "next/server";
import { getAdminSessionFromRequest } from "@/lib/auth";
import { requireTursoClient } from "@/lib/turso";

export async function GET(request: NextRequest) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (session.papel !== "ADMIN_PRINCIPAL") {
    return NextResponse.json(
      { error: "Acesso restrito ao administrador principal." },
      { status: 403 },
    );
  }

  try {
    const db = requireTursoClient();
    const result = await db.execute({
      sql: `
        SELECT id, nome_completo, apelido, papel, status, criado_em
        FROM administradores
        WHERE status = 'PENDENTE'
        ORDER BY criado_em ASC, id ASC
      `,
      args: [],
    });

    const pendentes = result.rows.map((row) => ({
      id: Number(row.id),
      nome_completo: String(row.nome_completo),
      apelido: String(row.apelido),
      papel: String(row.papel),
      status: String(row.status),
      criado_em: String(row.criado_em),
    }));

    return NextResponse.json({ pendentes });
  } catch (err) {
    console.error("Erro em GET /api/admin/aprovacoes:", err);
    return NextResponse.json(
      { error: "Erro interno ao listar aprovações pendentes." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (session.papel !== "ADMIN_PRINCIPAL") {
    return NextResponse.json(
      { error: "Acesso restrito ao administrador principal." },
      { status: 403 },
    );
  }

  let body: { id?: unknown; status?: unknown };
  try {
    body = (await request.json()) as { id?: unknown; status?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  const adminId = Number(body.id);
  const newStatus = typeof body.status === "string" ? body.status.trim() : "";

  if (!Number.isInteger(adminId) || adminId <= 0) {
    return NextResponse.json(
      { error: "ID de administrador inválido." },
      { status: 400 },
    );
  }

  if (newStatus !== "APROVADO" && newStatus !== "RECUSADO") {
    return NextResponse.json(
      { error: "Status deve ser 'APROVADO' ou 'RECUSADO'." },
      { status: 400 },
    );
  }

  if (adminId === session.id) {
    return NextResponse.json(
      { error: "Não é permitido alterar o status da própria conta." },
      { status: 400 },
    );
  }

  try {
    const db = requireTursoClient();
    const updateResult = await db.execute({
      sql: `
        UPDATE administradores
        SET status = ?
        WHERE id = ? AND status = 'PENDENTE'
      `,
      args: [newStatus, adminId],
    });

    if (updateResult.rowsAffected === 0) {
      return NextResponse.json(
        { error: "Solicitação pendente não encontrada." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      id: adminId,
      status: newStatus,
      message:
        newStatus === "APROVADO"
          ? "Administrador aprovado com sucesso."
          : "Solicitação recusada com sucesso.",
    });
  } catch (err) {
    console.error("Erro em PATCH /api/admin/aprovacoes:", err);
    return NextResponse.json(
      { error: "Erro interno ao atualizar status." },
      { status: 500 },
    );
  }
}
