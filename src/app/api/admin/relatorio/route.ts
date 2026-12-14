import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { getAdminSessionFromRequest } from "@/lib/auth";
import { formatTimeHHMM, getWeekDateRange } from "@/lib/datetime";
import { requireTursoClient } from "@/lib/turso";

const EVENT_LABELS: Record<string, string> = {
  SAIDA_ALMOCO: "Saída para o almoço",
  RETORNO_TARDE: "Retorno para a escola",
};

export async function GET(request: NextRequest) {
  const session = await getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const mes = searchParams.get("mes") ?? "";
  const semana = searchParams.get("semana") ?? "todas";

  const range = getWeekDateRange(mes, semana);
  if (!range) {
    return NextResponse.json(
      {
        error:
          "Parâmetros inválidos. Informe mes=YYYY-MM e semana=todas|1|2|3|4|5.",
      },
      { status: 400 },
    );
  }

  try {
    const db = requireTursoClient();

    const rows = range.hasDays
      ? (
          await db.execute({
            sql: `
              SELECT
                r.data_registro,
                r.hora_registro,
                r.tipo_evento,
                a.iniciais,
                a.tag_uid
              FROM registros_ponto r
              INNER JOIN alunos a ON a.id = r.aluno_id
              WHERE r.data_registro >= ? AND r.data_registro <= ?
              ORDER BY r.data_registro ASC, r.hora_registro ASC, r.id ASC
            `,
            args: [range.startDate, range.endDate],
          })
        ).rows
      : [];

    const sheetData = rows.map((row) => ({
      Data: String(row.data_registro),
      Hora:
        formatTimeHHMM(String(row.hora_registro)) ?? String(row.hora_registro),
      "Aluno (Iniciais)": String(row.iniciais),
      Evento: EVENT_LABELS[String(row.tipo_evento)] ?? String(row.tipo_evento),
      "Tag UID": String(row.tag_uid),
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet =
      sheetData.length > 0
        ? XLSX.utils.json_to_sheet(sheetData)
        : XLSX.utils.aoa_to_sheet([
            ["Data", "Hora", "Aluno (Iniciais)", "Evento", "Tag UID"],
          ]);

    worksheet["!cols"] = [
      { wch: 14 },
      { wch: 10 },
      { wch: 24 },
      { wch: 24 },
      { wch: 16 },
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, "Frequencia");
    const buffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const safeMes = mes.trim();
    const filename = `relatorio-ponto-${safeMes}-${range.slug}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Erro em GET /api/admin/relatorio:", err);
    return NextResponse.json(
      { error: "Erro interno ao gerar relatório." },
      { status: 500 },
    );
  }
}
