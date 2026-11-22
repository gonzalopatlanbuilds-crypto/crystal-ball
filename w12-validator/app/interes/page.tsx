import type { Metadata } from "next";
import FormularioInteres from "@/components/FormularioInteres";
import { piezaDeQuery } from "@/lib/interes";

export const metadata: Metadata = {
  title: "Antes de seguir — Validator",
  description: "Deja tu WhatsApp o correo, sin crear cuenta.",
};

// Página pública de captura (semana 15, mockup assets/w15-mockup-interes.png).
// Destino de P1, P2 y L2: /interes?pieza=p1|p2|l2. Sin sesión, sin
// redirigir a /login. Sin el banner de datos simulados: este formulario
// sí es real y guarda una fila real.
export default async function InteresPage({ searchParams }: PageProps<"/interes">) {
  const { pieza } = await searchParams;

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <p className="text-sm font-bold tracking-wide text-[#0b5e52] uppercase">Validator</p>
        <h1 className="mt-2 text-2xl font-bold text-zinc-900">Antes de seguir, ¿cómo te buscamos?</h1>
        <FormularioInteres pieza={piezaDeQuery(pieza)} />
      </main>
    </div>
  );
}
