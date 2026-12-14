import { NextResponse, type NextRequest } from "next/server";
import { normalizeAccessKey } from "@/lib/access-key";
import {
  formatTimeHHMM,
  isFutureDateInRecife,
  isValidDateString,
} from "@/lib/datetime";
import { requireTursoClient } from "@/lib/turso";

export async function POST(request: NextRequest) {
  let body: { chave_acesso?: unknown; data?: unknown };
  try {
    body = (await request.json()) as { chave_acesso?: unknown; data?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  if (typeof body.chave_acesso !== "string" || !body.chave_acesso.trim()) {
    return NextResponse.json(
      { error: "Informe a chave de acesso." },
      { status: 400 },
    );
  }

  const chaveAcesso = normalizeAccessKey(body.chave_acesso);
  const rawDate =
    typeof body.data === "string" && body.data.trim() ? body.data.trim() : null;

  if (rawDate) {
    if (!isValidDateString(rawDate)) {
      return NextResponse.json(
        { error: "Data inválida. Use o formato YYYY-MM-DD." },
        { status: 400 },
      );
    }

    if (isFutureDateInRecife(rawDate)) {
      return NextResponse.json(
        { error: "Não é possível consultar datas futuras." },
        { status: 400 },
      );
    }
  }

  try {
    const db = requireTursoClient();

    const alunoResult = await db.execute({
      sql: "SELECT id, iniciais FROM alunos WHERE chave_acesso = ? AND ativo = 1 LIMIT 1",
      args: [chaveAcesso],
    });

    const aluno = alunoResult.rows[0];
    if (!aluno) {
      return NextResponse.json(
        { error: "Chave não encontrada." },
        { status: 404 },
      );
    }

    const alunoId = Number(aluno.id);
    const iniciais = String(aluno.iniciais);

    if (!rawDate) {
      return NextResponse.json({
        aluno_id: alunoId,
        iniciais,
      });
    }

    const registrosResult = await db.execute({
      sql: `
        SELECT id, hora_registro, tipo_evento
        FROM registros_ponto
        WHERE aluno_id = ? AND data_registro = ?
        ORDER BY hora_registro ASC, id ASC
      `,
      args: [alunoId, rawDate],
    });

    const registros = registrosResult.rows.map((row) => ({
      id: Number(row.id),
      hora_registro: String(row.hora_registro),
      hora_formatada: formatTimeHHMM(String(row.hora_registro)),
      tipo_evento: String(row.tipo_evento),
    }));

    const primeiraSaida = registros.find(
      (r) => r.tipo_evento === "SAIDA_ALMOCO",
    );
    const ultimoRetorno = [...registros]
      .reverse()
      .find((r) => r.tipo_evento === "RETORNO_TARDE");

    return NextResponse.json({
      aluno_id: alunoId,
      iniciais,
      data: rawDate,
      saida_almoco: primeiraSaida?.hora_formatada ?? null,
      retorno_tarde: ultimoRetorno?.hora_formatada ?? null,
      registros,
    });
  } catch (err) {
    console.error("Erro em POST /api/responsavel/consulta:", err);
    return NextResponse.json(
      { error: "Erro interno ao consultar registros." },
      { status: 500 },
    );
  }
}
