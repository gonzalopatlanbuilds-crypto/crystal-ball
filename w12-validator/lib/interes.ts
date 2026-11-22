// /interes (semana 15): validación pura del formulario de captura.
// Lógica pura: test:logica la cubre. Los mismos límites viven en la base
// (sql/schema.sql, interes_distribucion), porque la anon key es pública y
// este chequeo se puede saltar con un POST directo.

export const PIEZAS = ["p1", "p2", "l2"] as const;
export type Pieza = (typeof PIEZAS)[number] | "otra";

export const NOMBRE_MAX = 80;
export const CONTACTO_MAX = 120;
export const RESPUESTA_MAX = 500;

export const MENSAJE_GRACIAS = "Gracias — nada se pierde. Lo siguiente lo verás por WhatsApp o correo.";
export const MENSAJE_REGISTRO = "Tu respuesta queda registrada con fecha. No se vende ni se comparte.";

// ?pieza=p2 → "p2". Sin pieza, repetida (?pieza=p1&pieza=p2) o con un
// valor desconocido → "otra": el envío se guarda igual, sin atribuírselo a
// una pieza que quizá no lo trajo.
export function piezaDeQuery(valor: string | string[] | undefined | null): Pieza {
  if (typeof valor !== "string") return "otra";
  const v = valor.trim().toLowerCase();
  return (PIEZAS as readonly string[]).includes(v) ? (v as Pieza) : "otra";
}

// Caracteres reales (no unidades UTF-16), igual que char_length en Postgres.
export const largo = (s: string) => [...s].length;

const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// WhatsApp: se aceptan espacios, guiones, puntos, paréntesis y un + inicial
// (así escribe la gente un número) y se guardan solo los dígitos, 10 a 13.
export function normalizarContacto(
  crudo: string
): { tipo: "whatsapp" | "correo"; valor: string } | null {
  const c = crudo.trim();
  if (c === "") return null;
  if (c.includes("@")) return CORREO.test(c) ? { tipo: "correo", valor: c } : null;
  if (!/^\+?[\d\s().-]+$/.test(c)) return null;
  const digitos = c.replace(/\D/g, "");
  return /^\d{10,13}$/.test(digitos) ? { tipo: "whatsapp", valor: digitos } : null;
}

export type EntradaInteres = {
  pieza: string | null | undefined;
  nombre: string | null | undefined;
  contacto: string | null | undefined;
  respuesta: string | null | undefined;
};

export type FilaInteres = {
  pieza: Pieza;
  contacto: string;
  nombre: string | null;
  respuesta_abierta: string | null;
};

export type ErroresInteres = Partial<Record<"nombre" | "contacto" | "respuesta", string>>;

export function validarInteres(
  e: EntradaInteres
): { ok: true; fila: FilaInteres } | { ok: false; errores: ErroresInteres } {
  const errores: ErroresInteres = {};
  const nombre = (e.nombre ?? "").trim();
  const contactoCrudo = (e.contacto ?? "").trim();
  const respuesta = (e.respuesta ?? "").trim();

  if (largo(nombre) > NOMBRE_MAX) errores.nombre = `Máximo ${NOMBRE_MAX} caracteres (llevas ${largo(nombre)}).`;

  let contacto: string | null = null;
  if (contactoCrudo === "") {
    errores.contacto = "Escribe tu WhatsApp o tu correo para poder responderte.";
  } else if (largo(contactoCrudo) > CONTACTO_MAX) {
    errores.contacto = `Máximo ${CONTACTO_MAX} caracteres.`;
  } else {
    const n = normalizarContacto(contactoCrudo);
    if (!n) errores.contacto = "Escribe un WhatsApp de 10 a 13 dígitos o un correo como tu@correo.com.";
    else contacto = n.valor;
  }

  if (largo(respuesta) > RESPUESTA_MAX) errores.respuesta = `Máximo ${RESPUESTA_MAX} caracteres (llevas ${largo(respuesta)}).`;

  if (Object.keys(errores).length > 0 || contacto === null) return { ok: false, errores };
  return {
    ok: true,
    fila: {
      pieza: piezaDeQuery(e.pieza),
      contacto,
      nombre: nombre === "" ? null : nombre,
      respuesta_abierta: respuesta === "" ? null : respuesta,
    },
  };
}
