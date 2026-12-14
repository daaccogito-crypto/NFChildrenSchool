import { describe, expect, it } from "vitest";
import {
  generateAccessKey,
  normalizeAccessKey,
  normalizeTagUid,
} from "../src/lib/access-key";
import {
  formatFullDatePtBr,
  formatTimeHHMM,
  getRecifeNow,
  getWeekDateRange,
  isFutureDateInRecife,
  isValidDateString,
} from "../src/lib/datetime";

describe("Utilitários de data e hora (America/Recife)", () => {
  it("converte corretamente horário UTC noturno para a data local de Recife (UTC-3)", () => {
    // 2026-05-10 01:30:00 UTC === 2026-05-09 22:30:00 America/Recife
    const utcDate = new Date("2026-05-10T01:30:00.000Z");
    const recife = getRecifeNow(utcDate);

    expect(recife.dataRegistro).toBe("2026-05-09");
    expect(recife.horaRegistro).toBe("22:30:00");
    expect(recife.utcSqlDatetime).toBe("2026-05-10 01:30:00");
  });

  it("valida datas reais e rejeita datas impossíveis", () => {
    expect(isValidDateString("2026-02-28")).toBe(true);
    expect(isValidDateString("2024-02-29")).toBe(true);
    expect(isValidDateString("2026-02-29")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("25-01-2026")).toBe(false);
  });

  it("identifica datas futuras com base no dia atual em Recife", () => {
    const fixedNow = new Date("2026-06-15T15:00:00.000Z"); // 12:00 Recife
    expect(isFutureDateInRecife("2026-06-15", fixedNow)).toBe(false);
    expect(isFutureDateInRecife("2026-06-14", fixedNow)).toBe(false);
    expect(isFutureDateInRecife("2026-06-16", fixedNow)).toBe(true);
  });

  it("formata horários para HH:MM e datas por extenso em português", () => {
    expect(formatTimeHHMM("12:04:59")).toBe("12:04");
    expect(formatTimeHHMM(null)).toBeNull();
    expect(formatFullDatePtBr("2026-01-25")).toContain("25 de janeiro de 2026");
  });

  it("calcula corretamente os intervalos fixos das semanas do mês", () => {
    expect(getWeekDateRange("2026-07", "1")).toMatchObject({
      startDate: "2026-07-01",
      endDate: "2026-07-07",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-07", "2")).toMatchObject({
      startDate: "2026-07-08",
      endDate: "2026-07-14",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-07", "3")).toMatchObject({
      startDate: "2026-07-15",
      endDate: "2026-07-21",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-07", "4")).toMatchObject({
      startDate: "2026-07-22",
      endDate: "2026-07-28",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-07", "5")).toMatchObject({
      startDate: "2026-07-29",
      endDate: "2026-07-31",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-02", "5")).toMatchObject({
      hasDays: false,
    });
    expect(getWeekDateRange("2024-02", "5")).toMatchObject({
      startDate: "2024-02-29",
      endDate: "2024-02-29",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-02", "todas")).toMatchObject({
      startDate: "2026-02-01",
      endDate: "2026-02-28",
      hasDays: true,
    });
    expect(getWeekDateRange("2026-13", "1")).toBeNull();
    expect(getWeekDateRange("2026-07", "6")).toBeNull();
  });
});

describe("Utilitários de chave de acesso e Tag UID", () => {
  it("gera chaves alfanuméricas aleatórias no formato ESC-XXXX-XX sem caracteres ambíguos", () => {
    const keys = new Set<string>();
    for (let i = 0; i < 50; i += 1) {
      const key = generateAccessKey();
      expect(key).toMatch(/^ESC-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{2}$/);
      keys.add(key);
    }
    expect(keys.size).toBe(50);
  });

  it("normaliza chave de acesso e Tag UID", () => {
    expect(normalizeAccessKey("  esc-8492-k7 ")).toBe("ESC-8492-K7");
    expect(normalizeTagUid(" a4:f1 90-2b ")).toBe("A4F1902B");
  });
});
