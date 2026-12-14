"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { formatFullDatePtBr, getDaysInMonth } from "@/lib/datetime";

interface ResponsavelFlowProps {
  todayRecife: string; // YYYY-MM-DD
}

interface StudentInfo {
  alunoId: number;
  iniciais: string;
  chaveAcesso: string;
}

interface DayResult {
  data: string;
  saidaAlmoco: string | null;
  retornoTarde: string | null;
}

const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function parseYMD(dateStr: string): {
  year: number;
  month: number;
  day: number;
} {
  const [y, m, d] = dateStr.split("-").map(Number);
  return { year: y, month: m, day: d };
}

function toYMD(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function ResponsavelFlow({ todayRecife }: ResponsavelFlowProps) {
  const today = parseYMD(todayRecife);

  const [step, setStep] = useState<"key" | "calendar" | "result">("key");
  const [chaveInput, setChaveInput] = useState("");
  const [student, setStudent] = useState<StudentInfo | null>(null);
  const [viewYear, setViewYear] = useState(today.year);
  const [viewMonth, setViewMonth] = useState(today.month); // 1..12
  const [selectedDate, setSelectedDate] = useState(todayRecife);
  const [dayResult, setDayResult] = useState<DayResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleValidateKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = chaveInput.trim();
    if (!cleaned) {
      setError("Informe sua chave de acesso.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/responsavel/consulta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chave_acesso: cleaned }),
      });

      const payload = (await response.json()) as {
        aluno_id?: number;
        iniciais?: string;
        error?: string;
      };

      if (!response.ok || !payload.aluno_id || !payload.iniciais) {
        setError(payload.error ?? "Chave não encontrada.");
        return;
      }

      setStudent({
        alunoId: payload.aluno_id,
        iniciais: payload.iniciais,
        chaveAcesso: cleaned.toUpperCase(),
      });
      setSelectedDate(todayRecife);
      setViewYear(today.year);
      setViewMonth(today.month);
      setStep("calendar");
    } catch {
      setError("Erro de conexão ao consultar a chave. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFetchDay() {
    if (!student || !selectedDate) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/responsavel/consulta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chave_acesso: student.chaveAcesso,
          data: selectedDate,
        }),
      });

      const payload = (await response.json()) as {
        data?: string;
        saida_almoco?: string | null;
        retorno_tarde?: string | null;
        error?: string;
      };

      if (!response.ok) {
        setError(payload.error ?? "Não foi possível consultar esta data.");
        return;
      }

      setDayResult({
        data: payload.data ?? selectedDate,
        saidaAlmoco: payload.saida_almoco ?? null,
        retornoTarde: payload.retorno_tarde ?? null,
      });
      setStep("result");
    } catch {
      setError("Erro de conexão ao buscar os horários. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  function handlePrevMonth() {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  const canGoNextMonth =
    viewYear < today.year ||
    (viewYear === today.year && viewMonth < today.month);

  function handleNextMonth() {
    if (!canGoNextMonth) return;
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleNewSearch() {
    setStep("key");
    setStudent(null);
    setDayResult(null);
    setChaveInput("");
    setError(null);
  }

  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const firstWeekday = new Date(
    Date.UTC(viewYear, viewMonth - 1, 1, 12, 0, 0),
  ).getUTCDay();

  const calendarCells: Array<number | null> = [
    ...Array.from<null>({ length: firstWeekday }).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  while (calendarCells.length % 7 !== 0) {
    calendarCells.push(null);
  }

  return (
    <div className="flex w-full max-w-xl flex-col items-center">
      <div className="mb-4 flex w-full items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-300 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Link>
        {student && step !== "key" ? (
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white">
            Aluno: {student.iniciais}
          </span>
        ) : null}
      </div>

      <h1 className="mb-5 text-center text-3xl font-bold tracking-tight text-white sm:text-4xl">
        Acesso Individual
      </h1>

      <div className="w-full rounded-3xl bg-[#e53935] p-6 shadow-2xl sm:p-8">
        {step === "key" ? (
          <form onSubmit={handleValidateKey} className="space-y-5">
            <p className="text-center text-lg font-medium text-white sm:text-xl">
              Confira horário de saída e retorno
            </p>

            <div>
              <label
                htmlFor="chave-acesso"
                className="mb-2 block text-base font-bold text-white"
              >
                Insira sua chave de acesso
              </label>
              <input
                id="chave-acesso"
                name="chave_acesso"
                type="text"
                autoComplete="off"
                placeholder="Ex.: ESC-8492-K7"
                value={chaveInput}
                onChange={(e) => setChaveInput(e.target.value)}
                className="w-full rounded-xl bg-white px-4 py-3.5 text-base font-medium uppercase tracking-wider text-zinc-900 placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-400 focus:outline-2 focus:outline-offset-2 focus:outline-[#ffd000]"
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
                  buscando...
                </>
              ) : (
                "buscar"
              )}
            </button>
          </form>
        ) : null}

        {step === "calendar" && student ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-bold text-white">Escolha uma data</p>
              <span className="rounded-lg bg-black/20 px-3 py-1 text-sm font-semibold text-white">
                Aluno: {student.iniciais}
              </span>
            </div>

            <div className="rounded-2xl bg-white p-4 text-zinc-900 shadow-inner sm:p-5">
              <div className="mb-3 flex items-center justify-between border-b border-zinc-200 pb-3">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Mês anterior"
                  className="rounded-lg p-1.5 text-zinc-700 transition-colors hover:bg-zinc-100"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <span className="text-lg font-bold capitalize text-zinc-900">
                  {MONTH_NAMES[viewMonth - 1]} {viewYear}
                </span>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  disabled={!canGoNextMonth}
                  aria-label="Próximo mês"
                  className="rounded-lg p-1.5 text-zinc-700 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-zinc-500">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-1">
                    {day}
                  </div>
                ))}
              </div>

              <div className="mt-1 grid grid-cols-7 gap-1 text-center">
                {calendarCells.map((dayNumber, idx) => {
                  if (dayNumber === null) {
                    return (
                      <div
                        key={`empty-${idx}`}
                        className="h-10 rounded-lg border border-transparent"
                      />
                    );
                  }

                  const cellDate = toYMD(viewYear, viewMonth, dayNumber);
                  const isFuture = cellDate > todayRecife;
                  const isSelected = cellDate === selectedDate;
                  const isToday = cellDate === todayRecife;

                  return (
                    <button
                      key={cellDate}
                      type="button"
                      disabled={isFuture}
                      onClick={() => {
                        setSelectedDate(cellDate);
                        setError(null);
                      }}
                      className={[
                        "h-10 rounded-lg border text-sm font-medium transition-colors",
                        isSelected
                          ? "border-[#1d4ed8] bg-[#bfdbfe] font-bold text-zinc-950"
                          : isFuture
                            ? "cursor-not-allowed border-zinc-100 bg-zinc-50 text-zinc-300"
                            : "cursor-pointer border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-100",
                        isToday && !isSelected
                          ? "ring-2 ring-inset ring-[#e53935]/60"
                          : "",
                      ].join(" ")}
                    >
                      {dayNumber}
                    </button>
                  );
                })}
              </div>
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
              type="button"
              onClick={handleFetchDay}
              disabled={loading || !selectedDate}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#ffd000] px-6 py-3.5 text-lg font-bold text-zinc-950 shadow-sm transition-all hover:bg-[#ffda33] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  consultando...
                </>
              ) : (
                "visualizar"
              )}
            </button>

            <button
              type="button"
              onClick={handleNewSearch}
              className="w-full cursor-pointer text-center text-sm font-medium text-white/90 underline-offset-4 hover:underline"
            >
              Usar outra chave de acesso
            </button>
          </div>
        ) : null}

        {step === "result" && student && dayResult ? (
          <div className="space-y-5">
            <div className="text-center">
              <p className="text-xl font-bold text-white sm:text-2xl">
                {formatFullDatePtBr(dayResult.data)}
              </p>
              <p className="mt-1 text-sm font-medium text-red-100">
                Aluno: {student.iniciais}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <p className="mb-1.5 text-base font-bold text-white">
                  Horário de Saída
                </p>
                <div className="w-full rounded-xl bg-white px-4 py-3.5 text-center text-xl font-bold text-zinc-900">
                  {dayResult.saidaAlmoco ?? (
                    <span className="text-base font-medium text-zinc-500">
                      Sem registro
                    </span>
                  )}
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-base font-bold text-white">
                  Horário de Retorno
                </p>
                <div className="w-full rounded-xl bg-white px-4 py-3.5 text-center text-xl font-bold text-zinc-900">
                  {dayResult.retornoTarde ?? (
                    <span className="text-base font-medium text-zinc-500">
                      Sem registro
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleNewSearch}
                className="w-full cursor-pointer rounded-xl bg-[#ffd000] px-6 py-3.5 text-lg font-bold text-zinc-950 shadow-sm transition-all hover:bg-[#ffda33]"
              >
                Nova Pesquisa
              </button>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep("calendar");
                }}
                className="w-full cursor-pointer text-center text-sm font-medium text-white/90 underline-offset-4 hover:underline"
              >
                Consultar outra data deste aluno
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
