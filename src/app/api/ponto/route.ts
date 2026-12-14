import { NextResponse, type NextRequest } from "next/server";
import { normalizeTagUid } from "@/lib/access-key";
import { isValidEsp32ApiKey } from "@/lib/auth";
import { getRecifeNow, parseUtcSqlDatetime } from "@/lib/datetime";
import { requireTursoClient } from "@/lib/turso";

const DUPLICATE_WINDOW_MS = 3 * 60 * 1000; // 3 minutes

export async function POST(request: NextRequest) {
  if (!process.env.ESP32_API_KEY?.trim()) {
    return NextResponse.json(
      { error: "Chave de API do leitor não configurada no servidor." },
      { status: 500 },
    );
  }

  const providedKey = request.headers.get("x-api-key");
  if (!isValidEsp32ApiKey(providedKey)) {
    return NextResponse.json(
      { error: "Chave de API inválida." },
      { status: 401 },
    );
  }

  let body: { tag_uid?: unknown };
  try {
    body = (await request.json()) as { tag_uid?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Corpo da requisição inválido." },
      { status: 400 },
    );
  }

  if (typeof body.tag_uid !== "string" || !body.tag_uid.trim()) {
    return NextResponse.json(
      { error: "O campo tag_uid é obrigatório." },
      { status: 400 },
    );
  }

  const tagUid = normalizeTagUid(body.tag_uid);
  if (!tagUid) {
    return NextResponse.json(
      { error: "O campo tag_uid é obrigatório." },
      { status: 400 },
    );
  }

  try {
    const db = requireTursoClient();

    const alunoResult = await db.execute({
      sql: "SELECT id, iniciais FROM alunos WHERE tag_uid = ? AND ativo = 1 LIMIT 1",
      args: [tagUid],
    });

    const aluno = alunoResult.rows[0];
    if (!aluno) {
      return NextResponse.json(
        { error: "Cartão não cadastrado ou inativo." },
        { status: 404 },
      );
    }

    const alunoId = Number(aluno.id);
    const iniciais = String(aluno.iniciais);
    const now = new Date();
    const { dataRegistro, horaRegistro, utcSqlDatetime } = getRecifeNow(now);

    const lastRecordResult = await db.execute({
      sql: `
        SELECT id, data_registro, tipo_evento, criado_em_utc
        FROM registros_ponto
        WHERE aluno_id = ?
        ORDER BY id DESC
        LIMIT 1
      `,
      args: [alunoId],
    });

    const lastRecord = lastRecordResult.rows[0];
    if (lastRecord && typeof lastRecord.criado_em_utc === "string") {
      const lastDate = parseUtcSqlDatetime(lastRecord.criado_em_utc);
      if (lastDate) {
        const diffMs = now.getTime() - lastDate.getTime();
        if (diffMs >= 0 && diffMs < DUPLICATE_WINDOW_MS) {
          return NextResponse.json(
            {
              error:
                "Ponto já registrado recentemente. Aguarde 3 minutos para nova leitura.",
            },
            { status: 429 },
          );
        }
      }
    }

    const lastTodayResult = await db.execute({
      sql: `
        SELECT tipo_evento
        FROM registros_ponto
        WHERE aluno_id = ? AND data_registro = ?
        ORDER BY id DESC
        LIMIT 1
      `,
      args: [alunoId, dataRegistro],
    });

    const lastTodayEvent = lastTodayResult.rows[0]?.tipo_evento;
    const tipoEvento =
      lastTodayEvent === "SAIDA_ALMOCO" ? "RETORNO_TARDE" : "SAIDA_ALMOCO";

    const insertResult = await db.execute({
      sql: `
        INSERT INTO registros_ponto (aluno_id, data_registro, hora_registro, tipo_evento, criado_em_utc)
        VALUES (?, ?, ?, ?, ?)
      `,
      args: [alunoId, dataRegistro, horaRegistro, tipoEvento, utcSqlDatetime],
    });

    return NextResponse.json(
      {
        id: Number(insertResult.lastInsertRowid ?? 0),
        aluno_id: alunoId,
        iniciais,
        data_registro: dataRegistro,
        hora_registro: horaRegistro,
        tipo_evento: tipoEvento,
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("Erro em POST /api/ponto:", err);
    return NextResponse.json(
      { error: "Erro interno ao registrar ponto." },
      { status: 500 },
    );
  }
}
