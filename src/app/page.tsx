import Image from "next/image";
import { getTursoClient } from "@/lib/turso";

export const dynamic = "force-dynamic";

type DbStatus =
  | {
      state: "connected";
      counts: {
        alunos: number;
        registrosPonto: number;
        administradores: number;
      };
    }
  | {
      state: "missing_env";
    }
  | {
      state: "error";
    };

async function checkDatabaseRead(): Promise<DbStatus> {
  const client = getTursoClient();

  if (!client) {
    return { state: "missing_env" };
  }

  try {
    const result = await client.execute(`
      SELECT
        (SELECT COUNT(*) FROM alunos) AS alunos,
        (SELECT COUNT(*) FROM registros_ponto) AS registros_ponto,
        (SELECT COUNT(*) FROM administradores) AS administradores
    `);

    const row = result.rows[0];
    return {
      state: "connected",
      counts: {
        alunos: Number(row?.alunos ?? 0),
        registrosPonto: Number(row?.registros_ponto ?? 0),
        administradores: Number(row?.administradores ?? 0),
      },
    };
  } catch (err) {
    console.error("Erro ao testar leitura no Turso:", err);
    return { state: "error" };
  }
}

export default async function HomePage() {
  const dbStatus = await checkDatabaseRead();

  return (
    <div className="relative min-h-screen overflow-hidden bg-black text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 right-0 flex w-full max-w-3xl items-center justify-end opacity-90"
      >
        <Image
          src="/circulos.png"
          alt=""
          width={960}
          height={960}
          priority
          className="h-auto w-full translate-x-1/4 object-contain sm:translate-x-1/5"
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-6 sm:px-10 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <Image
              src="/tag-logo.jpeg"
              alt="Logo TAG"
              width={72}
              height={72}
              priority
              className="h-14 w-14 rounded-full object-cover sm:h-18 sm:w-18"
            />
            <div className="leading-tight">
              <p className="text-lg font-medium text-white sm:text-2xl">
                Tecnologia de
              </p>
              <p className="text-lg font-medium text-white sm:text-2xl">
                Acesso e Gestão
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 sm:gap-7">
            <Image
              src="/nite2-logo.png"
              alt="Logo NITE²"
              width={140}
              height={64}
              priority
              className="h-10 w-auto object-contain sm:h-14"
            />
            <Image
              src="/ete-logo.png"
              alt="Logo ETE Deputado Afonso Ferraz"
              width={130}
              height={72}
              priority
              className="h-10 w-auto object-contain sm:h-14"
            />
          </div>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center py-12 text-center">
          <h1 className="max-w-2xl text-2xl font-semibold tracking-tight text-white sm:text-4xl">
            Sistema de Controle de Ponto Escolar
          </h1>
          <p className="mt-3 max-w-xl text-sm text-zinc-300 sm:text-base">
            Página inicial de verificação de deploy na Vercel e leitura do banco
            de dados Turso.
          </p>

          <div className="mt-10 grid w-full max-w-2xl grid-cols-1 gap-5 sm:grid-cols-2">
            <div
              aria-disabled="true"
              className="rounded-full bg-[#1f9d45] px-8 py-4 text-center text-base font-semibold text-white opacity-90 shadow-[0_6px_0_#146c2e]"
            >
              Acesso Administrador
              <span className="mt-1 block text-xs font-normal text-green-100">
                Em breve
              </span>
            </div>

            <div
              aria-disabled="true"
              className="rounded-full bg-[#e53935] px-8 py-4 text-center text-base font-semibold text-white opacity-90 shadow-[0_6px_0_#9f1f1c]"
            >
              Acesso Individual
              <span className="mt-1 block text-xs font-normal text-red-100">
                Em breve
              </span>
            </div>
          </div>

          <section
            aria-label="Status da conexão com o banco de dados"
            className="mt-12 w-full max-w-lg rounded-2xl border border-white/15 bg-zinc-950/85 p-6 text-left backdrop-blur-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-300">
                Leitura do Banco (Turso)
              </h2>
              {dbStatus.state === "connected" ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Conectado
                </span>
              ) : dbStatus.state === "missing_env" ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-300">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Variáveis pendentes
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-300">
                  <span className="h-2 w-2 rounded-full bg-red-400" />
                  Erro de conexão
                </span>
              )}
            </div>

            {dbStatus.state === "connected" && (
              <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-white/5 p-3">
                  <dt className="text-xs text-zinc-400">Alunos</dt>
                  <dd className="mt-1 text-xl font-bold text-white">
                    {dbStatus.counts.alunos}
                  </dd>
                </div>
                <div className="rounded-xl bg-white/5 p-3">
                  <dt className="text-xs text-zinc-400">Registros</dt>
                  <dd className="mt-1 text-xl font-bold text-white">
                    {dbStatus.counts.registrosPonto}
                  </dd>
                </div>
                <div className="rounded-xl bg-white/5 p-3">
                  <dt className="text-xs text-zinc-400">Admins</dt>
                  <dd className="mt-1 text-xl font-bold text-white">
                    {dbStatus.counts.administradores}
                  </dd>
                </div>
              </dl>
            )}

            {dbStatus.state === "missing_env" && (
              <p className="mt-3 text-sm text-zinc-300">
                Configure <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">TURSO_DATABASE_URL</code> e{" "}
                <code className="rounded bg-white/10 px-1.5 py-0.5 text-amber-200">TURSO_AUTH_TOKEN</code> nas variáveis de ambiente da Vercel (ou em <code className="rounded bg-white/10 px-1.5 py-0.5">.env.local</code>) para validar a leitura.
              </p>
            )}

            {dbStatus.state === "error" && (
              <p className="mt-3 text-sm text-red-200">
                Não foi possível ler os dados do Turso. Verifique a URL, o token e se as tabelas foram criadas corretamente.
              </p>
            )}
          </section>
        </main>

        <footer className="text-center text-xs text-zinc-500">
          NITE² · ETE Deputado Afonso Ferraz
        </footer>
      </div>
    </div>
  );
}
