"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export function AdminAuthCard() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");

  const [apelido, setApelido] = useState("");
  const [senha, setSenha] = useState("");
  const [nomeCompleto, setNomeCompleto] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apelido, senha }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? "Não foi possível entrar.");
        return;
      }

      router.push("/admin/painel");
      router.refresh();
    } catch {
      setError("Erro de conexão ao realizar login. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/admin/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome_completo: nomeCompleto,
          apelido,
          senha,
        }),
      });

      const payload = (await response.json()) as {
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Não foi possível enviar a solicitação.");
        return;
      }

      setSuccessMessage(
        payload.message ??
          "Solicitação enviada. Aguarde a aprovação do administrador principal.",
      );
      setNomeCompleto("");
      setApelido("");
      setSenha("");
      setMode("login");
    } catch {
      setError("Erro de conexão ao enviar solicitação. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError(null);
    setSuccessMessage(null);
    setSenha("");
  }

  return (
    <div className="flex w-full max-w-xl flex-col items-center">
      <div className="mb-4 flex w-full items-center justify-start">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-300 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Link>
      </div>

      <h1 className="mb-5 text-center text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Acesso Administrador
      </h1>

      <div className="w-full rounded-3xl bg-[#169b42] p-6 shadow-2xl sm:p-8">
        {mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label
                htmlFor="admin-login"
                className="mb-2 block text-base font-bold text-white"
              >
                Login
              </label>
              <input
                id="admin-login"
                name="apelido"
                type="text"
                autoComplete="username"
                required
                placeholder="Seu apelido"
                value={apelido}
                onChange={(e) => setApelido(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3.5 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>

            <div>
              <label
                htmlFor="admin-senha"
                className="mb-2 block text-base font-bold text-white"
              >
                Senha
              </label>
              <input
                id="admin-senha"
                name="senha"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3.5 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-black/30 px-4 py-2.5 text-sm font-medium text-amber-100"
              >
                {error}
              </p>
            ) : null}

            {successMessage ? (
              <p
                role="status"
                className="rounded-xl bg-black/25 px-4 py-3 text-sm font-medium text-white"
              >
                {successMessage}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffd000] px-6 py-3.5 text-lg font-bold text-zinc-950 shadow-sm transition-all hover:bg-[#ffda33] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  entrando...
                </>
              ) : (
                "entrar"
              )}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => switchMode("register")}
                className="cursor-pointer text-sm font-medium text-white/95 underline-offset-4 hover:underline"
              >
                Solicitar conta de administrador
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <p className="text-center text-base font-medium text-green-50">
              Solicitação de acesso administrativo (requer aprovação)
            </p>

            <div>
              <label
                htmlFor="cad-nome"
                className="mb-1.5 block text-base font-bold text-white"
              >
                Nome completo
              </label>
              <input
                id="cad-nome"
                name="nome_completo"
                type="text"
                autoComplete="name"
                required
                placeholder="Ex.: Maria Silva"
                value={nomeCompleto}
                onChange={(e) => setNomeCompleto(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>

            <div>
              <label
                htmlFor="cad-apelido"
                className="mb-1.5 block text-base font-bold text-white"
              >
                Apelido (Login)
              </label>
              <input
                id="cad-apelido"
                name="apelido"
                type="text"
                autoComplete="username"
                required
                placeholder="Ex.: maria.silva"
                value={apelido}
                onChange={(e) => setApelido(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>

            <div>
              <label
                htmlFor="cad-senha"
                className="mb-1.5 block text-base font-bold text-white"
              >
                Senha
              </label>
              <input
                id="cad-senha"
                name="senha"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="Mínimo de 6 caracteres"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-xl bg-black/30 px-4 py-2.5 text-sm font-medium text-amber-100"
              >
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffd000] px-6 py-3.5 text-lg font-bold text-zinc-950 shadow-sm transition-all hover:bg-[#ffda33] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  enviando...
                </>
              ) : (
                "solicitar acesso"
              )}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="cursor-pointer text-sm font-medium text-white/95 underline-offset-4 hover:underline"
              >
                Já tenho conta aprovada — voltar ao login
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
