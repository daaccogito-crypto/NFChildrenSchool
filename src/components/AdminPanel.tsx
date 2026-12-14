"use client";

import { useState, type FormEvent } from "react";
import {
  Check,
  Copy,
  Download,
  Loader2,
  LogOut,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import type { AdminSession } from "@/lib/auth";

export interface PendingAdmin {
  id: number;
  nome_completo: string;
  apelido: string;
  criado_em: string;
}

export interface AlunoItem {
  id: number;
  iniciais: string;
  tag_uid: string;
  chave_acesso: string;
}

interface AdminPanelProps {
  admin: AdminSession;
  defaultYear: number;
  defaultMonth: number; // 1..12
  initialPendentes: PendingAdmin[];
  initialAlunos: AlunoItem[];
}

const MONTHS = [
  { value: "01", label: "janeiro" },
  { value: "02", label: "fevereiro" },
  { value: "03", label: "março" },
  { value: "04", label: "abril" },
  { value: "05", label: "maio" },
  { value: "06", label: "junho" },
  { value: "07", label: "julho" },
  { value: "08", label: "agosto" },
  { value: "09", label: "setembro" },
  { value: "10", label: "outubro" },
  { value: "11", label: "novembro" },
  { value: "12", label: "dezembro" },
];

const WEEKS = [
  { value: "todas", label: "Todas as semanas" },
  { value: "1", label: "Semana 1 (01 a 07)" },
  { value: "2", label: "Semana 2 (08 a 14)" },
  { value: "3", label: "Semana 3 (15 a 21)" },
  { value: "4", label: "Semana 4 (22 a 28)" },
  { value: "5", label: "Semana 5 (29 ao fim do mês)" },
];

export function AdminPanel({
  admin,
  defaultYear,
  defaultMonth,
  initialPendentes,
  initialAlunos,
}: AdminPanelProps) {
  const router = useRouter();
  const yearOptions = [defaultYear - 1, defaultYear, defaultYear + 1];

  // Report state
  const [selectedYear, setSelectedYear] = useState(String(defaultYear));
  const [selectedMonth, setSelectedMonth] = useState(
    String(defaultMonth).padStart(2, "0"),
  );
  const [selectedWeek, setSelectedWeek] = useState("todas");
  const [downloading, setDownloading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Approvals state (ADMIN_PRINCIPAL only)
  const [pendentes, setPendentes] = useState<PendingAdmin[]>(initialPendentes);
  const [approvalMessage, setApprovalMessage] = useState<string | null>(null);
  const [processingApprovalId, setProcessingApprovalId] = useState<
    number | null
  >(null);

  // Quick student/tag registration state
  const [iniciais, setIniciais] = useState("");
  const [tagUid, setTagUid] = useState("");
  const [creatingAluno, setCreatingAluno] = useState(false);
  const [alunoError, setAlunoError] = useState<string | null>(null);
  const [createdAluno, setCreatedAluno] = useState<AlunoItem | null>(null);
  const [alunos, setAlunos] = useState<AlunoItem[]>(initialAlunos);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin");
    router.refresh();
  }

  async function handleDownloadReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDownloading(true);
    setReportError(null);

    const mesParam = `${selectedYear}-${selectedMonth}`;
    const url = `/api/admin/relatorio?mes=${encodeURIComponent(mesParam)}&semana=${encodeURIComponent(selectedWeek)}`;

    try {
      const response = await fetch(url);
      if (response.status === 401) {
        router.push("/admin");
        return;
      }

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setReportError(
          errPayload.error ?? "Não foi possível gerar o relatório.",
        );
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `relatorio-ponto-${mesParam}-${selectedWeek === "todas" ? "todas" : `semana-${selectedWeek}`}.xlsx`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      setReportError("Erro de conexão ao baixar a planilha.");
    } finally {
      setDownloading(false);
    }
  }

  async function handleApproval(id: number, status: "APROVADO" | "RECUSADO") {
    setProcessingApprovalId(id);
    setApprovalMessage(null);

    try {
      const response = await fetch("/api/admin/aprovacoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });

      const payload = (await response.json()) as {
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        setApprovalMessage(payload.error ?? "Erro ao atualizar solicitação.");
        return;
      }

      setPendentes((prev) => prev.filter((item) => item.id !== id));
      setApprovalMessage(payload.message ?? "Atualizado.");
    } finally {
      setProcessingApprovalId(null);
    }
  }

  async function handleCreateAluno(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreatingAluno(true);
    setAlunoError(null);
    setCreatedAluno(null);

    try {
      const response = await fetch("/api/admin/alunos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ iniciais, tag_uid: tagUid }),
      });

      const payload = (await response.json()) as {
        aluno?: AlunoItem;
        error?: string;
      };

      if (!response.ok || !payload.aluno) {
        setAlunoError(payload.error ?? "Não foi possível cadastrar o aluno.");
        return;
      }

      setCreatedAluno(payload.aluno);
      setAlunos((prev) => [payload.aluno!, ...prev]);
      setIniciais("");
      setTagUid("");
    } catch {
      setAlunoError("Erro de conexão ao cadastrar aluno.");
    } finally {
      setCreatingAluno(false);
    }
  }

  async function handleCopyKey(key: string) {
    try {
      await navigator.clipboard.writeText(key);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-zinc-950/80 px-5 py-3.5 backdrop-blur-sm">
        <div>
          <p className="text-sm font-semibold text-white">
            {admin.nome_completo}
          </p>
          <p className="text-xs text-zinc-400">
            @{admin.apelido} ·{" "}
            {admin.papel === "ADMIN_PRINCIPAL"
              ? "Administrador Principal"
              : "Administrador"}
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
        >
          <LogOut className="h-4 w-4" />
          Sair
        </button>
      </div>

      {/* Card Principal: Relatórios */}
      <section aria-labelledby="titulo-relatorios" className="w-full">
        <h1
          id="titulo-relatorios"
          className="mb-4 text-center text-3xl font-bold tracking-tight text-white sm:text-4xl"
        >
          Relatórios {selectedYear}
        </h1>

        <form
          onSubmit={handleDownloadReport}
          className="w-full space-y-5 rounded-3xl bg-[#169b42] p-6 shadow-2xl sm:p-8"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="relatorio-ano"
                className="mb-1.5 block text-base font-bold text-white"
              >
                Ano
              </label>
              <select
                id="relatorio-ano"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium text-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={String(year)}>
                    {year}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="relatorio-mes"
                className="mb-1.5 block text-base font-bold text-white"
              >
                Mês
              </label>
              <select
                id="relatorio-mes"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium capitalize text-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="relatorio-semana"
              className="mb-1.5 block text-base font-bold text-white"
            >
              Semana
            </label>
            <select
              id="relatorio-semana"
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(e.target.value)}
              className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium text-zinc-900 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
            >
              {WEEKS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          {reportError ? (
            <p
              role="alert"
              className="rounded-xl bg-black/30 px-4 py-2.5 text-sm font-medium text-amber-100"
            >
              {reportError}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={downloading}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffd000] px-6 py-3.5 text-lg font-bold text-zinc-950 shadow-sm transition-all hover:bg-[#ffda33] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {downloading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                gerando planilha...
              </>
            ) : (
              <>
                <Download className="h-5 w-5" />
                download (.xlsx)
              </>
            )}
          </button>
        </form>
      </section>

      {/* Bloco Exclusivo do ADMIN_PRINCIPAL: Aprovações Pendentes */}
      {admin.papel === "ADMIN_PRINCIPAL" ? (
        <section
          aria-labelledby="titulo-aprovacoes"
          className="w-full rounded-3xl bg-[#169b42] p-6 shadow-2xl sm:p-8"
        >
          <div className="mb-4 flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-[#ffd000]" />
            <h2
              id="titulo-aprovacoes"
              className="text-xl font-bold text-white sm:text-2xl"
            >
              Aprovações Pendentes
            </h2>
          </div>

          {approvalMessage ? (
            <p
              role="status"
              className="mb-4 rounded-xl bg-black/25 px-4 py-2.5 text-sm font-medium text-white"
            >
              {approvalMessage}
            </p>
          ) : null}

          {pendentes.length === 0 ? (
            <p className="rounded-xl bg-white/15 px-4 py-3 text-sm font-medium text-white">
              Nenhuma solicitação de administrador aguardando aprovação.
            </p>
          ) : (
            <ul className="space-y-3">
              {pendentes.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 text-zinc-900"
                >
                  <div>
                    <p className="font-bold text-zinc-900">
                      {item.nome_completo}
                    </p>
                    <p className="text-xs text-zinc-600">@{item.apelido}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={processingApprovalId === item.id}
                      onClick={() => handleApproval(item.id, "APROVADO")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#169b42] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#128036] disabled:opacity-60"
                    >
                      <Check className="h-4 w-4" />
                      Aprovar
                    </button>
                    <button
                      type="button"
                      disabled={processingApprovalId === item.id}
                      onClick={() => handleApproval(item.id, "RECUSADO")}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#e53935] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#c62828] disabled:opacity-60"
                    >
                      <X className="h-4 w-4" />
                      Recusar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Cadastro Rápido de Aluno / Tag */}
      <section
        aria-labelledby="titulo-cadastro-tag"
        className="w-full rounded-3xl bg-[#169b42] p-6 shadow-2xl sm:p-8"
      >
        <div className="mb-2 flex items-center gap-2.5">
          <UserPlus className="h-6 w-6 text-[#ffd000]" />
          <h2
            id="titulo-cadastro-tag"
            className="text-xl font-bold text-white sm:text-2xl"
          >
            Cadastro Rápido de Aluno / Tag
          </h2>
        </div>
        <p className="mb-5 text-sm text-green-50">
          Por privacidade (LGPD), registre apenas as iniciais e a turma — nunca
          o nome completo nem a matrícula.
        </p>

        <form onSubmit={handleCreateAluno} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="aluno-iniciais"
                className="mb-1.5 block text-sm font-bold text-white"
              >
                Iniciais e Turma
              </label>
              <input
                id="aluno-iniciais"
                type="text"
                required
                placeholder="Ex.: J.P.S. (2ºA)"
                value={iniciais}
                onChange={(e) => setIniciais(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>

            <div>
              <label
                htmlFor="aluno-tag"
                className="mb-1.5 block text-sm font-bold text-white"
              >
                UID do Cartão RFID
              </label>
              <input
                id="aluno-tag"
                type="text"
                required
                placeholder="Ex.: A4F1902B"
                value={tagUid}
                onChange={(e) => setTagUid(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3 text-base font-medium uppercase text-zinc-900 placeholder:normal-case placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
              />
            </div>
          </div>

          {alunoError ? (
            <p
              role="alert"
              className="rounded-xl bg-black/30 px-4 py-2.5 text-sm font-medium text-amber-100"
            >
              {alunoError}
            </p>
          ) : null}

          {createdAluno ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3.5 text-zinc-900"
            >
              <div>
                <p className="text-xs font-semibold uppercase text-emerald-700">
                  Aluno cadastrado — entregue esta chave ao responsável:
                </p>
                <p className="mt-0.5 text-lg font-extrabold tracking-wider text-zinc-950">
                  {createdAluno.chave_acesso}
                </p>
                <p className="text-xs text-zinc-600">
                  {createdAluno.iniciais} · Tag {createdAluno.tag_uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyKey(createdAluno.chave_acesso)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#ffd000] px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-[#ffda33]"
              >
                {copiedKey === createdAluno.chave_acesso ? (
                  <>
                    <Check className="h-4 w-4" />
                    Copiada
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Copiar chave
                  </>
                )}
              </button>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={creatingAluno}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffd000] px-6 py-3.5 text-base font-bold text-zinc-950 shadow-sm transition-all hover:bg-[#ffda33] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {creatingAluno ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                cadastrando...
              </>
            ) : (
              "cadastrar aluno e gerar chave"
            )}
          </button>
        </form>

        {alunos.length > 0 ? (
          <div className="mt-6">
            <h3 className="mb-2.5 text-sm font-bold uppercase tracking-wide text-green-50">
              Alunos recentes ({alunos.length})
            </h3>
            <div className="max-h-60 overflow-y-auto rounded-2xl bg-white text-zinc-900">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-zinc-100 text-xs uppercase text-zinc-600">
                  <tr>
                    <th className="px-4 py-2.5">Iniciais</th>
                    <th className="px-4 py-2.5">Tag UID</th>
                    <th className="px-4 py-2.5">Chave</th>
                    <th className="px-4 py-2.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {alunos.map((aluno) => (
                    <tr key={aluno.id}>
                      <td className="px-4 py-2.5 font-medium">
                        {aluno.iniciais}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs text-zinc-700">
                        {aluno.tag_uid}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-xs font-bold text-zinc-900">
                        {aluno.chave_acesso}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleCopyKey(aluno.chave_acesso)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-300 px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                        >
                          {copiedKey === aluno.chave_acesso ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copiar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
