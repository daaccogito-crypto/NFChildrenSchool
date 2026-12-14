import { NextResponse, type NextRequest } from "next/server";
import { getAdminSessionFromRequest, type AdminRole } from "@/lib/auth";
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
        SELECT id, nome_completo, apelido, papel, status
        FROM administradores
        WHERE id = ?
        LIMIT 1
      `,
      args: [session.id],
    });

    const row = result.rows[0];
    if (!row || String(row.status) !== "APROVADO") {
      return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
    }

    return NextResponse.json({
      admin: {
        id: Number(row.id),
        nome_completo: String(row.nome_completo),
        apelido: String(row.apelido),
        papel: String(row.papel) as AdminRole,
      },
    });
  } catch (err) {
    console.error("Erro em GET /api/admin/me:", err);
    return NextResponse.json(
      { error: "Erro interno ao verificar sessão." },
      { status: 500 },
    );
  }
}
