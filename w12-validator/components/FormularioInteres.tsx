"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  largo,
  MENSAJE_GRACIAS,
  MENSAJE_REGISTRO,
  RESPUESTA_MAX,
  validarInteres,
  type ErroresInteres,
  type Pieza,
} from "@/lib/interes";

// Formulario de /interes (mockup assets/w15-mockup-interes.png). Insert
// directo con la anon key: la tabla es insert-only (RLS + grants), así que
// el cliente nunca puede leer, editar ni borrar lo que envió. El insert va
// sin .select(): pedir la fila de vuelta necesitaría permiso de lectura.
// Sin maxLength en los campos: el navegador cortaría en silencio un texto
// pegado; preferimos decir que es largo y no enviar nada.
export default function FormularioInteres({ pieza }: { pieza: Pieza }) {
  const [errores, setErrores] = useState<ErroresInteres>({});
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [largoRespuesta, setLargoRespuesta] = useState(0);
  // Hardening Semana 16 (hallazgo reproducido en producción): si alguien
  // da Enviar antes de que React termine de hidratar, onSubmit todavía no
  // está conectado y el navegador manda el <form> nativo (sin method
  // explícito = GET) a esta misma URL, con los campos vacíos como query
  // params ("?contacto=&nombre=...") y sin mostrar ningún error. El botón
  // nace deshabilitado y solo se habilita cuando el componente ya montó:
  // esto también bloquea el envío implícito al dar Enter en un campo, no
  // solo el clic.
  const [montado, setMontado] = useState(false);
  useEffect(() => {
    // Caso documentado de la propia guía de React para evitar diferencias
    // de hidratación (servidor vs. cliente): no hay forma de derivarlo
    // durante el render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMontado(true);
  }, []);

  async function enviar(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (enviando) return;
    const datos = new FormData(ev.currentTarget);
    const v = validarInteres({
      pieza: datos.get("pieza") as string | null,
      nombre: datos.get("nombre") as string | null,
      contacto: datos.get("contacto") as string | null,
      respuesta: datos.get("respuesta") as string | null,
    });
    setErrorEnvio(null);
    if (!v.ok) {
      setErrores(v.errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const { error } = await createClient().from("interes_distribucion").insert(v.fila);
      if (error) {
        console.error("interes: no se pudo guardar", error);
        setErrorEnvio("No se pudo guardar tu respuesta. Intenta de nuevo en un momento.");
      } else {
        setEnviado(true);
      }
    } catch (e) {
      console.error("interes: no se pudo guardar", e);
      setErrorEnvio("No se pudo guardar tu respuesta. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return (
      <div role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-emerald-900">
        <p className="font-semibold">{MENSAJE_GRACIAS}</p>
        <p className="mt-2 text-sm">{MENSAJE_REGISTRO}</p>
      </div>
    );
  }

  const campo = "mt-1 w-full rounded-lg border px-3 py-2.5 text-base text-zinc-900 placeholder:text-zinc-400";
  const borde = (hayError: boolean) => (hayError ? "border-red-400" : "border-zinc-300");

  return (
    <form onSubmit={enviar} noValidate className="mt-6 grid gap-4">
      <input type="hidden" name="pieza" value={pieza} />

      <div>
        <label htmlFor="nombre" className="block text-sm text-zinc-700">Nombre o apodo (opcional)</label>
        <input id="nombre" name="nombre" autoComplete="nickname" placeholder="ej. Mari"
          aria-invalid={!!errores.nombre} aria-describedby={errores.nombre ? "error-nombre" : undefined}
          className={`${campo} ${borde(!!errores.nombre)}`} />
        {errores.nombre && <p id="error-nombre" className="mt-1 text-sm text-red-700">{errores.nombre}</p>}
      </div>

      <div>
        <label htmlFor="contacto" className="block text-sm text-zinc-700">WhatsApp o correo</label>
        <input id="contacto" name="contacto" placeholder="10 dígitos o tu@correo.com"
          aria-required="true" aria-invalid={!!errores.contacto} aria-describedby={errores.contacto ? "error-contacto" : undefined}
          className={`${campo} ${borde(!!errores.contacto)}`} />
        {errores.contacto && <p id="error-contacto" className="mt-1 text-sm text-red-700">{errores.contacto}</p>}
      </div>

      <div>
        <label htmlFor="respuesta" className="block text-sm text-zinc-700">¿Cómo concilias esto hoy? (opcional)</label>
        <input id="respuesta" name="respuesta" placeholder="en Excel, cada quien el suyo..."
          onChange={(e) => setLargoRespuesta(largo(e.target.value.trim()))}
          aria-invalid={!!errores.respuesta} aria-describedby="contador-respuesta"
          className={`${campo} ${borde(!!errores.respuesta)}`} />
        <p id="contador-respuesta" className={`mt-1 text-xs ${largoRespuesta > RESPUESTA_MAX ? "text-red-700" : "text-zinc-500"}`}>
          {largoRespuesta}/{RESPUESTA_MAX}
        </p>
        {errores.respuesta && <p className="mt-1 text-sm text-red-700">{errores.respuesta}</p>}
      </div>

      {errorEnvio && <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">{errorEnvio}</p>}

      <button type="submit" disabled={enviando || !montado}
        className="w-full rounded-lg bg-[#0b5e52] px-4 py-3 text-base font-semibold text-white hover:bg-[#094c43] disabled:opacity-50">
        {enviando ? "Enviando…" : "Enviar"}
      </button>

      <p className="text-xs text-zinc-500">{MENSAJE_REGISTRO}</p>
    </form>
  );
}
