import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

interface PageShellProps {
  children: ReactNode;
}

export function PageShell({ children }: PageShellProps) {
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
          height={540}
          sizes="(max-width: 768px) 100vw, 768px"
          preload
          fetchPriority="high"
          className="h-auto w-full translate-x-1/4 object-contain sm:translate-x-1/5"
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 py-6 sm:px-10 sm:py-8">
        <header className="flex flex-wrap items-center justify-between gap-5">
          <Link
            href="/"
            className="group flex items-center gap-3.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400 sm:gap-4"
          >
            <Image
              src="/tag-logo.jpeg"
              alt="Logo TAG"
              width={72}
              height={72}
              sizes="(max-width: 640px) 56px, 72px"
              className="h-14 w-14 rounded-full object-cover transition-transform group-hover:scale-105 sm:h-18 sm:w-18"
            />
            <div className="leading-tight">
              <p className="text-lg font-medium text-white sm:text-2xl">
                Tecnologia de
              </p>
              <p className="text-lg font-medium text-white sm:text-2xl">
                Acesso e Gestão
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-4 sm:gap-7">
            <Image
              src="/nite2-logo.png"
              alt="Logo NITE²"
              width={112}
              height={58}
              sizes="(max-width: 640px) 80px, 112px"
              className="h-10 w-auto object-contain sm:h-14"
            />
            <Image
              src="/ete-logo.png"
              alt="Logo ETE Deputado Afonso Ferraz"
              width={100}
              height={56}
              sizes="(max-width: 640px) 72px, 100px"
              className="h-10 w-auto object-contain sm:h-14"
            />
          </div>
        </header>

        <main className="flex flex-1 flex-col items-center justify-center py-10 sm:py-14">
          {children}
        </main>

        <footer className="text-center text-xs text-zinc-500">
          NITE² · ETE Deputado Afonso Ferraz
        </footer>
      </div>
    </div>
  );
}
