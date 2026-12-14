import Link from "next/link";
import { PageShell } from "@/components/PageShell";

export default function HomePage() {
  return (
    <PageShell>
      <div className="flex w-full max-w-3xl flex-col items-center text-center">
        <h1 className="sr-only sm:not-sr-only sm:mb-12 sm:text-3xl sm:font-semibold sm:tracking-tight sm:text-white/95">
          Sistema de Controle de Ponto Escolar
        </h1>

        <div className="grid w-full max-w-2xl grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-10">
          <Link
            href="/admin"
            className="flex items-center justify-center rounded-full bg-[#1f9d45] px-8 py-5 text-xl font-bold text-white shadow-[0_7px_0_#146c2e] transition-all hover:brightness-110 active:translate-y-1 active:shadow-[0_3px_0_#146c2e] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffd000]"
          >
            Acesso Administrador
          </Link>

          <Link
            href="/responsavel"
            className="flex items-center justify-center rounded-full bg-[#e53935] px-8 py-5 text-xl font-bold text-white shadow-[0_7px_0_#9f1f1c] transition-all hover:brightness-110 active:translate-y-1 active:shadow-[0_3px_0_#9f1f1c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#ffd000]"
          >
            Acesso Individual
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
