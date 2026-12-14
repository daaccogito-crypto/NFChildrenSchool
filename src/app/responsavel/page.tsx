import type { Metadata } from "next";
import { PageShell } from "@/components/PageShell";
import { ResponsavelFlow } from "@/components/ResponsavelFlow";
import { getRecifeNow } from "@/lib/datetime";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Acesso Individual — TAG",
  description: "Consulta de horários de saída e retorno escolar por chave.",
};

export default function ResponsavelPage() {
  const { dataRegistro } = getRecifeNow();

  return (
    <PageShell>
      <ResponsavelFlow todayRecife={dataRegistro} />
    </PageShell>
  );
}
