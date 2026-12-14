import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  AdminPanel,
  type AlunoItem,
  type PendingAdmin,
} from "@/components/AdminPanel";
import { PageShell } from "@/components/PageShell";
import { getAdminSessionFromCookies, type AdminRole } from "@/lib/auth";
import { getRecifeNow } from "@/lib/datetime";
import { getTursoClient } from "@/lib/turso";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Painel Administrativo — TAG",
  description:
    "Exportação de relatórios de frequência, aprovações e cadastro de tags.",
};

export default async function AdminPainelPage() {
  const session = await getAdminSessionFromCookies();
  if (!session) {
    redirect("/admin");
  }

  let verifiedAdmin = session;
  let initialPendentes: PendingAdmin[] = [];
  let initialAlunos: AlunoItem[] = [];

  const db = getTursoClient();
  if (db) {
    try {
      const adminResult = await db.execute({
        sql: `
          SELECT id, nome_completo, apelido, papel, status
          FROM administradores
          WHERE id = ?
          LIMIT 1
        `,
        args: [session.id],
      });
      const row = adminResult.rows[0];
      if (!row || String(row.status) !== "APROVADO") {
        redirect("/admin");
      }

      verifiedAdmin = {
        id: Number(row.id),
        nome_completo: String(row.nome_completo),
        apelido: String(row.apelido),
        papel: String(row.papel) as AdminRole,
      };

      const [alunosResult, pendentesResult] = await Promise.all([
        db.execute({
          sql: `
            SELECT id, iniciais, tag_uid, chave_acesso
            FROM alunos
            WHERE ativo = 1
            ORDER BY id DESC
            LIMIT 50
          `,
          args: [],
        }),
        verifiedAdmin.papel === "ADMIN_PRINCIPAL"
          ? db.execute({
              sql: `
                SELECT id, nome_completo, apelido, criado_em
                FROM administradores
                WHERE status = 'PENDENTE'
                ORDER BY criado_em ASC, id ASC
              `,
              args: [],
            })
          : Promise.resolve(null),
      ]);

      initialAlunos = alunosResult.rows.map((r) => ({
        id: Number(r.id),
        iniciais: String(r.iniciais),
        tag_uid: String(r.tag_uid),
        chave_acesso: String(r.chave_acesso),
      }));

      if (pendentesResult) {
        initialPendentes = pendentesResult.rows.map((r) => ({
          id: Number(r.id),
          nome_completo: String(r.nome_completo),
          apelido: String(r.apelido),
          criado_em: String(r.criado_em),
        }));
      }
    } catch (err) {
      if (
        err instanceof Error &&
        "digest" in err &&
        typeof (err as { digest?: unknown }).digest === "string" &&
        (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
      ) {
        throw err;
      }
      console.error("Erro ao validar administrador no painel:", err);
      redirect("/admin");
    }
  }

  const { dataRegistro } = getRecifeNow();
  const [yearStr, monthStr] = dataRegistro.split("-");

  return (
    <PageShell>
      <AdminPanel
        admin={verifiedAdmin}
        defaultYear={Number(yearStr)}
        defaultMonth={Number(monthStr)}
        initialPendentes={initialPendentes}
        initialAlunos={initialAlunos}
      />
    </PageShell>
  );
}
