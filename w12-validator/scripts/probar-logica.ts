// Prueba mecánica de la lógica pura (sin base de datos).
// Uso: npm run test:logica
import { crearOrgSchema, normalizarJoinCode, unirseOrgSchema } from "../lib/orgs.ts";
import { COLUMNAS, excedeTamano, FILAS_MAX, hoyMexico, MENSAJE_TAMANO, leerCsv, leerFecha, leerNumero, TAMANO_MAX_BYTES, validarArchivo } from "../lib/csv.ts";
import { CSV_EJEMPLO } from "../lib/ejemplo.ts";
import fs from "node:fs";
import { entradaLector, ENTRADA_MAX, type HallazgoParaIA } from "../lib/lector-ia.ts";
import { numerosEnTexto, revisarObservacion } from "../lib/guardia-lector.ts";
import { chequeoPorReglas, UMBRAL_PCT } from "../lib/chequeo-reglas.ts";
import { ESCENARIOS } from "./escenarios-lector.ts";
import { ESCENARIOS_W12 } from "./escenarios-w12.ts";
import { RESULTADO_COMPARACION } from "../lib/modelo-ia.ts";
import { eventoDeCarga } from "../lib/eventos.ts";
import { chipDeNivel, ETIQUETA_ESTADO_PRECIO, formatoMxn, NIVELES, normalizarFilas, pagosReales, SEGMENTOS, textoChipEvidencia, tonoEstado, type FilaPrecio } from "../lib/precios.ts";
import { enlacesNav, ENLACES_PUBLICOS } from "../lib/nav.ts";
import { CONTACTO_MAX, largo, MENSAJE_GRACIAS, MENSAJE_REGISTRO, NOMBRE_MAX, normalizarContacto, piezaDeQuery, RESPUESTA_MAX, validarInteres } from "../lib/interes.ts";
import { aTexto, borrarEscenario, calcular, CLAVE_ESCENARIOS, conteo, textoPagados, ESCENARIOS_MAX, ETIQUETA_ANUAL, guardarEscenario, leerCampos, leerEscenarios, MENSAJE_SIN_ALMACEN, recordarUltimo, SUPUESTOS_EJEMPLO, supuestosValidos, ultimoEscenario, type CamposTexto, type Supuestos } from "../lib/simulador.ts";
import { ahorroMensual, costoTiempoMes, cumpleRegla20, ESTIMACION_FUNDADOR, HOY as HOY_MEMO, precioMaximo, razonValorPrecio, REGLA_20, TOPE_PRECIO_SOBRE_AHORRO, validarEstimacion } from "../lib/memo.ts";
import type { FilaEvidencia } from "../lib/csv.ts";
import {
  describirHallazgo,
  detectarHallazgos,
  ETIQUETA_ESTADO,
  pendientesQueAplican,
  ETIQUETA_TIPO,
  reconstruir,
  type HallazgoGuardado,
  type HallazgoNuevo,
  type VersionHistorial,
} from "../lib/validador.ts";
import { CONSECUENCIA_DESCARTE, decisionSchema, diferenciaPorcentual, notaVisible, ETIQUETA_DECISION, HISTORIAL_DECISION, NOTA_MAX, SIGNIFICADO_DECISION } from "../lib/decisiones.ts";

let ok = 0;
let fail = 0;
function check(nombre: string, cond: boolean, detalle?: unknown) {
  if (cond) {
    ok++;
    console.log("PASS", nombre);
  } else {
    fail++;
    console.log("FAIL", nombre, JSON.stringify(detalle));
  }
}

// ---------- Feature 1: organizaciones ----------
check("join code en minúsculas y sin guion se normaliza", normalizarJoinCode(" abc234 ") === "ABC-234");
check("join code válido pasa", unirseOrgSchema.safeParse({ joinCode: "abc-234" }).success);
check("join code con 0/O se rechaza", !unirseOrgSchema.safeParse({ joinCode: "AB0-234" }).success);
check("nombre de org de 1 letra se rechaza", !crearOrgSchema.safeParse({ name: "x" }).success);

// ---------- Feature 2: archivo ----------
const HOY = "2026-10-25";
check("archivo .csv text/csv de 1 KB pasa", validarArchivo("proveedor.csv", "text/csv", 1024) === null);
check("archivo .CSV de Excel (application/vnd.ms-excel) pasa", validarArchivo("PROVEEDOR.CSV", "application/vnd.ms-excel", 10) === null);
check("archivo .xlsx se rechaza", validarArchivo("proveedor.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", 10) !== null);
check("archivo .csv con tipo image/png se rechaza", validarArchivo("truco.csv", "image/png", 10) !== null);
check("archivo vacío se rechaza", validarArchivo("vacio.csv", "text/csv", 0) !== null);
check(`archivo de más de ${TAMANO_MAX_BYTES / 1024} KB se rechaza`, validarArchivo("grande.csv", "text/csv", TAMANO_MAX_BYTES + 1) !== null);
check("archivo justo en el límite pasa", validarArchivo("limite.csv", "text/csv", TAMANO_MAX_BYTES) === null);

// Bug de la prueba mecánica: el formulario y el servidor usan la misma
// regla de tamaño (el formulario ya no envía lo que se va a rechazar).
check("tamaño: 200 KB exactos pasan", !excedeTamano(TAMANO_MAX_BYTES));
check("tamaño: 200 KB + 1 byte se rechaza", excedeTamano(TAMANO_MAX_BYTES + 1));
check("tamaño: 1.5 MB (lo que tumbaba la página) se rechaza", excedeTamano(1536002));
check("tamaño: el mensaje del formulario es el mismo del servidor", validarArchivo("grande.csv", "text/csv", 1536002) === MENSAJE_TAMANO && /200 KB/.test(MENSAJE_TAMANO));
// ---------- Feature 2: números ----------
const num = (t: string) => {
  const r = leerNumero(t);
  return "valor" in r ? r.valor : null;
};
check("12.5 → 12.5", num("12.5") === 12.5);
check("12,5 (coma decimal) → 12.5", num("12,5") === 12.5);
check("0,125 → 0.125 (sin ambigüedad)", num("0,125") === 0.125);
check("42 → 42", num(" 42 ") === 42);
for (const malo of ["1e3", "1E3", "NaN", "Infinity", "-Infinity", "-5", "+5", "1,234.5", "1.234,5", "1,234,567", "1.500", "1,500", "12.", ".5", "0x10", "12 5", "doce", "", "1_000"]) {
  check(`"${malo}" se rechaza`, num(malo) === null, leerNumero(malo));
}
check("separador de miles: el motivo lo dice", /miles/.test(JSON.stringify(leerNumero("1,234,567"))));
check("1,500 ambiguo: el motivo lo dice", /ambiguo/.test(JSON.stringify(leerNumero("1,500"))));

// ---------- Feature 2: fechas ----------
const fecha = (t: string) => {
  const r = leerFecha(t, HOY);
  return "valor" in r ? r.valor : null;
};
check("2026-09-15 pasa", fecha("2026-09-15") === "2026-09-15");
check("hoy pasa", fecha(HOY) === HOY);
check("mañana se rechaza (futuro)", fecha("2026-10-26") === null);
check("2026-02-30 se rechaza (no existe)", fecha("2026-02-30") === null);
check("2024-02-29 pasa (bisiesto)", fecha("2024-02-29") === "2024-02-29");
check("15/09/2026 se rechaza (formato)", fecha("15/09/2026") === null);
check("1999-12-31 se rechaza (antes de 2000)", fecha("1999-12-31") === null);
check("hoyMexico: 2026-10-26 03:00 UTC sigue siendo 25 en CDMX", hoyMexico(new Date("2026-10-26T03:00:00Z")) === "2026-10-25");

// ---------- Feature 2: CSV ----------
const CAB = COLUMNAS.join(",");
const ej = leerCsv(CSV_EJEMPLO, HOY);
check("ejemplo: 10 filas válidas, 0 rechazadas", ej.ok && ej.filas.length === 10 && ej.rechazadas.length === 0, ej);
check("ejemplo: 8 SKUs distintos y 2 proveedores", ej.ok && new Set(ej.filas.map((f) => f.sku)).size === 8 && new Set(ej.filas.map((f) => f.supplier)).size === 2);
check("ejemplo: todo marcado como simulado (SIM- y 'Simulado')", ej.ok && ej.filas.every((f) => f.sku.startsWith("SIM-") && /Simulado/.test(f.supplier) && f.evidence_folio.startsWith("FOL-SIM-")));
check("ejemplo: campo entre comillas con coma (\"papel, laminado\")", ej.ok && ej.filas.some((f) => f.material === "papel, laminado"));
check("ejemplo: \"12,5\" entre comillas → 12.5", ej.ok && ej.filas.some((f) => f.sku === "SIM-8890" && f.weight_g === 12.5));
check("ejemplo: procedencia = número de línea del archivo (cabecera = 1)", ej.ok && ej.filas[0].fila === 2 && ej.filas[9].fila === 11);

const mixto = [
  CAB,
  "SKU-1,Prov A,10,PET,2026-09-01,F-1",
  "SKU-2,Prov A,1e3,PET,2026-09-01,F-2",
  "SKU-3,Prov A,10,PET,2026-02-30,F-3",
  "SKU-4,Prov A,10,PET,2026-09-01",
  "",
  "SKU-5,,10,PET,2026-09-01,F-5",
  "SKU-1,Prov A,11,PET,2026-09-01,F-6",
  "SKU 7,Prov A,10,PET,2026-09-01,F-7",
  "SKU-8,=HYPERLINK(\"x\"),10,PET,2026-09-01,F-8",
  "SKU-9,Prov A,NaN,PET,2026-09-01,F-9",
  "SKU-10,Prov A,10,PET,2026-09-01,F-10",
  "SKU-11,\"Prov \"\"B\"\"\",10,PET,2026-09-01,F-11",
  "SKU-12,\"Prov sin cerrar,10,PET,2026-09-01,F-12",
].join("\r\n");
const m = leerCsv(mixto, HOY);
const motivo = (fila: number) => (m.ok ? m.rechazadas.find((x) => x.fila === fila)?.motivo ?? "" : "");
check("mixto: 3 válidas (SKU-1, SKU-10, SKU-11) y el resto reportadas, nada se tira en silencio", m.ok && m.filas.map((f) => f.sku).join() === "SKU-1,SKU-10,SKU-11" && m.rechazadas.length === 9, m);
check("mixto: 1e3 → fila 3 con motivo", /1e3/.test(motivo(3)));
check("mixto: fecha inexistente → fila 4", /no es una fecha que exista/.test(motivo(4)));
check("mixto: 5 columnas → fila 5 con el conteo", /5 columnas/.test(motivo(5)));
check("mixto: la línea vacía (6) no cuenta como fila", !m.ok || !m.rechazadas.some((x) => x.fila === 6));
check("mixto: proveedor vacío → fila 7", /falta supplier/.test(motivo(7)));
check("mixto: SKU+proveedor repetido → fila 8 apunta a la fila 2", /ya aparece en la fila 2/.test(motivo(8)));
check("mixto: sku con espacio → fila 9", /sku/.test(motivo(9)));
check("mixto: proveedor tipo fórmula → fila 10", /no puede empezar/.test(motivo(10)));
check("mixto: NaN → fila 11", /NaN/.test(motivo(11)));
check("mixto: comillas dobles escapadas → Prov \"B\"", m.ok && m.filas.some((f) => f.supplier === 'Prov "B"'));
check("mixto: comilla sin cerrar → fila 14", /comilla/.test(motivo(14)));

const pyc = leerCsv(["sku;supplier;weight_g;material;packaging_revision_date;evidence_folio", "S-1;Prov A;12,5;PET;2026-09-01;F-1"].join("\n"), HOY);
check("separador punto y coma (Excel en español) con coma decimal sin comillas", pyc.ok && pyc.filas[0]?.weight_g === 12.5, pyc);
const bom = leerCsv("﻿" + CAB.toUpperCase().replace("SKU", " Sku ") + ",notas\nS-1,Prov A,1,PET,2026-09-01,F-1,algo", HOY);
check("BOM, cabecera en mayúsculas/espacios y columna extra (ignorada y reportada)", bom.ok && bom.filas.length === 1 && bom.columnasIgnoradas.join() === "notas", bom);
const falta = leerCsv("sku,supplier,weight_g,material,evidence_folio\nS-1,Prov A,1,PET,F-1", HOY);
check("falta columna obligatoria → archivo rechazado con su nombre", !falta.ok && /packaging_revision_date/.test(falta.error), falta);
check("columna repetida → rechazado", !leerCsv(CAB + ",sku\n", HOY).ok);
check("solo cabecera → rechazado", !leerCsv(CAB + "\n\n", HOY).ok);
check("vacío → rechazado", !leerCsv("", HOY).ok);
check("binario (NUL) → rechazado", !leerCsv("sku\u0000", HOY).ok);
const muchas = [CAB, ...Array.from({ length: FILAS_MAX + 1 }, (_, i) => `S-${i},Prov A,1,PET,2026-09-01,F-${i}`)].join("\n");
check(`más de ${FILAS_MAX} filas → rechazado`, !leerCsv(muchas, HOY).ok);
const todasMalas = leerCsv(`${CAB}\nS-1,Prov A,abc,PET,2026-09-01,F-1`, HOY);
check("todas las filas malas: ok con 0 válidas (la acción no guarda nada y lo dice)", todasMalas.ok && todasMalas.filas.length === 0 && todasMalas.rechazadas.length === 1, todasMalas);

// ---------- Feature 3: motor de hallazgos ----------
if (!ej.ok) throw new Error("el ejemplo debe leerse");
const BASE = ej.filas;
const ver = (id: string, seq: number, uploaded_at: string, raw_rows: FilaEvidencia[], identical_to_previous = false): VersionHistorial =>
  ({ id, seq, uploaded_at, uploaded_by: "user-a", source_filename: `${id}.csv`, identical_to_previous, raw_rows });
const cambiar = (filas: FilaEvidencia[], sku: string, prov: string, cambio: Partial<FilaEvidencia>) =>
  filas.map((f) => (f.sku === sku && f.supplier.includes(prov) ? { ...f, ...cambio } : f));
const carga = (filas: FilaEvidencia[], nombre = "nueva.csv") => ({ source_filename: nombre, filas });
const V1 = ver("v1", 1, "2026-10-02T16:00:00Z", BASE);
const tipos = (hs: HallazgoNuevo[]) => hs.map((h) => `${h.type}:${h.sku}:${h.supplier}`).sort();

let hs = detectarHallazgos([], [], carga(BASE, "primera.csv"));
check("primera carga (sin historial): 0 hallazgos", hs.length === 0, hs);
hs = detectarHallazgos([V1], [], carga(BASE));
check("recarga idéntica: 0 hallazgos", hs.length === 0, hs);
hs = detectarHallazgos([V1], [], carga([...BASE].reverse().map((f, i) => ({ ...f, fila: i + 2 }))));
check("mismas filas en otro orden y otras filas: 0 hallazgos", hs.length === 0, hs);

// missing_supplier
hs = detectarHallazgos([V1], [], carga(BASE.filter((f) => !(f.sku === "SIM-4821" && f.supplier.includes("Alfa")))));
check("missing_supplier: falta SIM-4821 de Alfa → exactamente ese hallazgo", tipos(hs).join() === "missing_supplier:SIM-4821:Proveedor Simulado Alfa", hs);
const dm = hs[0]?.details as { ultima_aceptada: { version_id: string; fila: number; archivo: string } };
check("missing_supplier: procedencia de la última aceptada (v1, archivo y fila)", dm?.ultima_aceptada.version_id === "v1" && dm.ultima_aceptada.archivo === "v1.csv" && dm.ultima_aceptada.fila === 6, dm);
hs = detectarHallazgos([V1], [], carga(BASE.filter((f) => f.supplier.includes("Beta"))));
check("missing_supplier: un archivo solo de Beta no juzga a Alfa (0 hallazgos)", hs.length === 0, hs);
hs = detectarHallazgos([V1], [], carga(BASE.filter((f) => f.supplier.includes("Beta") && f.sku !== "SIM-6018")));
check("missing_supplier: archivo de Beta sin SIM-6018 → solo ese", tipos(hs).join() === "missing_supplier:SIM-6018:Proveedor Simulado Beta", hs);

// value_conflict
const pesoNuevo = cambiar(BASE, "SIM-1190", "Alfa", { weight_g: 24.5 });
hs = detectarHallazgos([V1], [], carga(pesoNuevo));
check("value_conflict: peso 18.2 → 24.5 de SIM-1190/Alfa → exactamente ese hallazgo", tipos(hs).join() === "value_conflict:SIM-1190:Proveedor Simulado Alfa", hs);
const dc = hs[0]?.details as { cambios: { campo: string; anterior: number; nuevo: number }[]; anterior: { version_id: string; fila: number }; nueva: { archivo: string; fila: number } };
check("value_conflict: muestra los dos valores", dc?.cambios.length === 1 && dc.cambios[0].campo === "weight_g" && dc.cambios[0].anterior === 18.2 && dc.cambios[0].nuevo === 24.5, dc);
check("value_conflict: y las dos procedencias (v1 fila 2 / nueva.csv fila 2)", dc?.anterior.version_id === "v1" && dc.anterior.fila === 2 && dc.nueva.archivo === "nueva.csv" && dc.nueva.fila === 2, dc);
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-1190", "Alfa", { material: "  pet " })));
check("value_conflict: PET vs pet con espacios (mayúsculas/espacios) no es conflicto", hs.length === 0, hs);
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-1190", "Alfa", { material: "PEAD", weight_g: 20 })));
check("value_conflict: peso y material cambian → 1 hallazgo con 2 cambios", hs.length === 1 && (hs[0].details as { cambios: unknown[] }).cambios.length === 2, hs);
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-1190", "Beta", { weight_g: 24.5 })));
check("value_conflict: el cambio en Beta no toca a Alfa (mismo SKU)", tipos(hs).join() === "value_conflict:SIM-1190:Proveedor Simulado Beta", hs);
check("value_conflict: ningún hallazgo trae estado (nace pendiente en la base)", hs.every((h) => !("status" in h)), hs);

// late_revision
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-7733", "Beta", { packaging_revision_date: "2026-10-09" })));
check("late_revision: revisión 9-oct después de la evidencia aceptada (2-oct) → ese hallazgo", tipos(hs).join() === "late_revision:SIM-7733:Proveedor Simulado Beta", hs);
const dl = hs[0]?.details as { fecha_revision: string; fecha_evidencia_aceptada: string };
check("late_revision: guarda las dos fechas", dl?.fecha_revision === "2026-10-09" && dl.fecha_evidencia_aceptada === "2026-10-02", dl);
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-7733", "Beta", { packaging_revision_date: "2026-10-02" })));
check("late_revision: revisión el MISMO día de la evidencia → no", hs.length === 0, hs);
const V1noche = ver("v1", 1, "2026-10-03T03:00:00Z", BASE); // 2-oct 21:00 en CDMX
hs = detectarHallazgos([V1noche], [], carga(cambiar(BASE, "SIM-7733", "Beta", { packaging_revision_date: "2026-10-03" })));
check("late_revision: compara contra la fecha en CDMX (3-oct 03:00 UTC = 2-oct) → 3-oct sí es posterior", tipos(hs).join() === "late_revision:SIM-7733:Proveedor Simulado Beta", hs);
hs = detectarHallazgos([V1], [], carga([...BASE, { ...BASE[0], sku: "SIM-NUEVO", evidence_folio: "FOL-SIM-0999", packaging_revision_date: "2026-10-20" }]));
check("late_revision: un SKU nuevo (sin evidencia aceptada) no es revisión tardía", hs.length === 0, hs);

// possible_duplicate
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-2034", "Alfa", { evidence_folio: "FOL-SIM-0001" })));
check("possible_duplicate: SIM-2034 reutiliza el folio de SIM-1190/Alfa (v1) → hallazgo", tipos(hs).includes("possible_duplicate:SIM-2034:Proveedor Simulado Alfa"), hs);
const dd = hs.find((h) => h.sku === "SIM-2034")?.details as { otros_usos: { version_id: string; sku: string }[] };
check("possible_duplicate: dice dónde más se usó (v1, SIM-1190)", dd?.otros_usos.some((u) => u.version_id === "v1" && u.sku === "SIM-1190"), dd);
check("possible_duplicate: en la misma carga, SIM-1190/Alfa con FOL-SIM-0001 también queda marcado", tipos(hs).includes("possible_duplicate:SIM-1190:Proveedor Simulado Alfa"), hs);
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-1190", "Alfa", { weight_g: 24.5 })));
check("possible_duplicate: mismo SKU + proveedor + folio reenviado NO es duplicado", !hs.some((h) => h.type === "possible_duplicate"), hs);
hs = detectarHallazgos([V1], [], carga(cambiar(BASE, "SIM-1190", "Alfa", { evidence_folio: "fol-sim-0006" })));
check("possible_duplicate: folio en minúsculas igual se detecta (FOL-SIM-0006 era de SIM-4821/Beta)", tipos(hs).includes("possible_duplicate:SIM-1190:Proveedor Simulado Alfa"), hs);
hs = detectarHallazgos([], [], carga([BASE[0], { ...BASE[2], evidence_folio: BASE[0].evidence_folio }]));
check("possible_duplicate: dos filas de la PRIMERA carga con el mismo folio → las dos marcadas", hs.length === 2 && hs.every((h) => h.type === "possible_duplicate"), hs);

// Deduplicación y "no se crea dos veces"
const guardado = (h: HallazgoNuevo, status: HallazgoGuardado["status"] = "pending"): HallazgoGuardado => ({ fingerprint: h.fingerprint, status });
const conflicto = detectarHallazgos([V1], [], carga(pesoNuevo))[0];
const V2 = ver("v2", 2, "2026-10-09T16:00:00Z", pesoNuevo);
const otroCambio = cambiar(pesoNuevo, "SIM-6018", "Beta", { weight_g: 60 });
hs = detectarHallazgos([V1, V2], [guardado(conflicto)], carga(otroCambio));
check("dedup: v3 con el mismo conflicto pendiente + otro cambio → solo el hallazgo nuevo (SIM-6018)", tipos(hs).join() === "value_conflict:SIM-6018:Proveedor Simulado Beta", hs);
hs = detectarHallazgos([V1, V2], [guardado(conflicto)], carga(pesoNuevo));
check("dedup: recargar v2 (idéntica a la última) → 0", hs.length === 0, hs);

// Aceptación: descartado = se acepta el valor nuevo; confirmado/pendiente = no.
let ac = reconstruir([V1, V2], [guardado(conflicto, "pending")]).aceptadas.get("sim-1190|proveedor simulado alfa");
check("aceptada con el conflicto PENDIENTE: sigue siendo 18.2 de v1", ac?.weight_g === 18.2 && ac.procedencia.version_id === "v1", ac);
ac = reconstruir([V1, V2], [guardado(conflicto, "confirmed")]).aceptadas.get("sim-1190|proveedor simulado alfa");
check("aceptada con el conflicto CONFIRMADO: sigue siendo 18.2 de v1", ac?.weight_g === 18.2 && ac.procedencia.version_id === "v1", ac);
ac = reconstruir([V1, V2], [guardado(conflicto, "discarded")]).aceptadas.get("sim-1190|proveedor simulado alfa");
check("aceptada con el conflicto DESCARTADO: pasa a 24.5 de v2", ac?.weight_g === 24.5 && ac.procedencia.version_id === "v2", ac);
ac = reconstruir([V1, V2], []).aceptadas.get("sim-1190|proveedor simulado alfa");
check("aceptada si el hallazgo nunca se guardó: no se acepta lo que nadie revisó (18.2)", ac?.weight_g === 18.2, ac);
hs = detectarHallazgos([V1, V2], [guardado(conflicto, "discarded")], carga(cambiar(BASE, "SIM-1190", "Alfa", { weight_g: 30 })));
check("tras descartar: el siguiente cambio (30 g) se compara contra 24.5 (la aceptada)", (hs[0]?.details as { cambios: { anterior: number }[] })?.cambios[0].anterior === 24.5, hs);
hs = detectarHallazgos([V1, V2], [guardado(conflicto, "confirmed")], carga(cambiar(BASE, "SIM-1190", "Alfa", { weight_g: 30 })));
check("tras confirmar: el siguiente cambio (30 g) se compara contra 18.2 (la referencia sigue siendo v1)", (hs[0]?.details as { cambios: { anterior: number }[] })?.cambios[0].anterior === 18.2, hs);
const V3identica = ver("v3", 3, "2026-10-10T16:00:00Z", pesoNuevo, true);
ac = reconstruir([V1, V2, V3identica], [guardado(conflicto)]).aceptadas.get("sim-1190|proveedor simulado alfa");
check("una versión idéntica a la anterior NO vuelve aceptado un valor pendiente (sigue 18.2)", ac?.weight_g === 18.2, ac);
// Recargar el mismo archivo después no "renueva" la fecha de la evidencia
// aceptada: si no, una revisión del 9-oct dejaría de ser tardía solo porque
// alguien volvió a subir el archivo del 2-oct el 20-oct.
const V2identicaTarde = ver("v2", 2, "2026-10-20T16:00:00Z", BASE, true);
hs = detectarHallazgos([V1, V2identicaTarde], [], carga(cambiar(BASE, "SIM-7733", "Beta", { packaging_revision_date: "2026-10-09" })));
check("recarga idéntica posterior no renueva la fecha aceptada: revisión 9-oct sigue siendo tardía (vs 2-oct)", tipos(hs).join() === "late_revision:SIM-7733:Proveedor Simulado Beta", hs);
ac = reconstruir([V1, V2identicaTarde], []).aceptadas.get("sim-7733|proveedor simulado beta");
check("…y la procedencia aceptada sigue siendo la versión original (v1), no la recarga", ac?.procedencia.version_id === "v1", ac);
const faltante = detectarHallazgos([V1], [], carga(BASE.filter((f) => f.sku !== "SIM-6018")))[0];
const V2sin = ver("v2", 2, "2026-10-09T16:00:00Z", BASE.filter((f) => f.sku !== "SIM-6018"));
const V3con = ver("v3", 3, "2026-10-10T16:00:00Z", BASE);
hs = detectarHallazgos([V1, V2sin, V3con], [guardado(faltante)], carga(BASE.filter((f) => f.sku !== "SIM-6018")));
check("missing_supplier: el SKU volvió (v3) y vuelve a faltar → hallazgo nuevo (otra huella)", hs.length === 1 && hs[0].type === "missing_supplier" && hs[0].fingerprint !== faltante.fingerprint, [hs, faltante.fingerprint]);

// Pendientes de cargas anteriores que siguen aplicando (prueba de usuarios:
// "no hay hallazgos nuevos" a secas escondía los pendientes).
let pq = pendientesQueAplican([V1, V2], [guardado(conflicto)], carga(otroCambio));
check("pendientes que aplican: v3 repite el conflicto PENDIENTE de v2 → esa huella (y no la nueva de SIM-6018)", pq.length === 1 && pq[0] === conflicto.fingerprint, pq);
pq = pendientesQueAplican([V1, V2], [guardado(conflicto)], carga(pesoNuevo));
check("pendientes que aplican: recarga idéntica de v2 (0 nuevos) → sigue mostrando el pendiente de v2", pq.join() === conflicto.fingerprint, pq);
pq = pendientesQueAplican([V1, V2], [guardado(conflicto, "confirmed")], carga(pesoNuevo));
check("pendientes que aplican: ya CONFIRMADO → no cuenta como pendiente", pq.length === 0, pq);
pq = pendientesQueAplican([V1, V2], [guardado(conflicto, "discarded")], carga(pesoNuevo));
check("pendientes que aplican: ya DESCARTADO → no cuenta", pq.length === 0, pq);
pq = pendientesQueAplican([V1, V2], [guardado(conflicto)], carga(BASE));
check("pendientes que aplican: la carga vuelve al valor de v1 (el conflicto ya no aplica) → 0", pq.length === 0, pq);
pq = pendientesQueAplican([V1, V2sin], [guardado(faltante)], carga(BASE.filter((f) => f.sku !== "SIM-6018")));
check("pendientes que aplican: el proveedor sigue faltando (misma huella, duplicado) → el faltante pendiente", pq.join() === faltante.fingerprint, pq);
pq = pendientesQueAplican([V1], [], carga(BASE));
check("pendientes que aplican: sin hallazgos guardados → 0", pq.length === 0, pq);

// Determinismo
const cargaDet = () => carga(cambiar(otroCambio, "SIM-2034", "Alfa", { evidence_folio: "FOL-SIM-0009", packaging_revision_date: "2026-10-20" }));
const r1 = JSON.stringify(detectarHallazgos([V2, V1], [guardado(conflicto, "discarded")], cargaDet()));
const r2 = JSON.stringify(detectarHallazgos([V2, V1], [guardado(conflicto, "discarded")], cargaDet()));
const r3 = JSON.stringify(detectarHallazgos([V1, V2], [guardado(conflicto, "discarded")], cargaDet()));
check("determinista: misma entrada → misma salida, y el orden del historial no importa", r1 === r2 && r1 === r3 && JSON.parse(r1).length >= 3, JSON.parse(r1));

// Textos: "verificado" nunca junto a una afirmación positiva
const textos = [
  ...Object.values(ETIQUETA_TIPO),
  ...Object.values(ETIQUETA_ESTADO),
  ...JSON.parse(r1).map((h: HallazgoNuevo) => describirHallazgo(h)),
  ...detectarHallazgos([V1], [], carga(BASE.filter((f) => f.sku !== "SIM-6018"))).map(describirHallazgo),
];
check("textos: ninguno dice verificado/a salvo 'sin verificar'", textos.every((t) => !/verificad[oa]/i.test(t.replace(/sin verificar/gi, ""))), textos);
check("textos: ninguno afirma cumplimiento, reciclaje o recuperación", textos.every((t) => !/cumple|recicl|recupera|aprobad/i.test(t)), textos);
check("textos: la etiqueta del duplicado es exactamente 'Posible duplicado, sin verificar'", ETIQUETA_TIPO.possible_duplicate === "Posible duplicado, sin verificar");
const V3misma = ver("v3", 3, "2026-10-12T16:00:00Z", BASE);
const dupVarias = detectarHallazgos([V1, V2, V3misma], [], carga(cambiar(BASE, "SIM-2034", "Alfa", { evidence_folio: "FOL-SIM-0001" }))).find((h) => h.sku === "SIM-2034");
check("describir duplicado: el folio usado por SIM-1190/Alfa en 3 versiones se nombra UNA vez (pares distintos)",
  !!dupVarias && describirHallazgo(dupVarias) === "Folio FOL-SIM-0001 también citado para SIM-1190 (Proveedor Simulado Alfa)", dupVarias && describirHallazgo(dupVarias));
check("describir value_conflict: 'Peso declarado: 18.2 g (anterior) vs 24.5 g (nuevo)'", describirHallazgo(conflicto) === "Peso declarado: 18.2 g (anterior) vs 24.5 g (nuevo)", describirHallazgo(conflicto));

// ---------- Feature 4: decisiones ----------
const UUID = "11111111-2222-3333-4444-555555555555";
const dec = (cambio: Record<string, unknown>) => decisionSchema.safeParse({ findingId: UUID, decision: "confirmed", note: "Nota real.", ...cambio });
check("decisión con nota → válida (y la nota se recorta)", dec({ note: "  Nota real.  " }).success && dec({ note: "  Nota real.  " }).data?.note === "Nota real.");
for (const [nombre, nota] of [["vacía", ""], ["solo espacios", "    "], ["solo saltos de línea y tabs", "\n\t \r\n"], ["ausente", undefined]] as const) {
  const r = dec({ note: nota });
  check(`decisión con nota ${nombre} → rechazada con "La nota es obligatoria"`, !r.success && /nota es obligatoria/i.test(r.error.issues[0].message), r);
}
// Bug de la prueba mecánica: notas invisibles pasaban trim() + \S.
for (const [nombre, nota] of [
  ["solo espacio de ancho cero", "​"],
  ["nbsp + em space + ancho cero (la que se coló en el proyecto real)", "  ​"],
  ["marcas de dirección", "‎‏"],
  ["puntuación sin letras", " ... — ¿? "],
] as const) {
  const r = dec({ note: nota });
  check(`decisión con nota invisible/sin contenido (${nombre}) → rechazada`, !r.success && /nota es obligatoria/i.test(r.error.issues[0].message), r);
}
check("notaVisible: la nota invisible que quedó en el proyecto real se marca (false)", notaVisible("  ​") === false);
check("notaVisible: una nota normal se muestra (true)", notaVisible("Señal de rediseño.") === true);
check("nota con ñ y acentos → válida", dec({ note: "Señal de diseño nuevo." }).success);
check("nota con un ancho cero en medio → se guarda sin él", dec({ note: "Er​ror de captura" }).data?.note === "Error de captura");
check(`nota de ${NOTA_MAX} caracteres → válida`, dec({ note: "x".repeat(NOTA_MAX) }).success);
check(`nota de ${NOTA_MAX + 1} caracteres → rechazada`, !dec({ note: "x".repeat(NOTA_MAX + 1) }).success);
check("decisión 'resuelto' → rechazada", !dec({ decision: "resuelto" }).success);
check("findingId que no es uuid → rechazado", !dec({ findingId: "1 or 1=1" }).success);
check("diferencia 18.2 → 24.5 = +34.6% (como el mockup)", diferenciaPorcentual(18.2, 24.5) === "+34.6%", diferenciaPorcentual(18.2, 24.5));
check("diferencia 55 → 50 = -9.1%", diferenciaPorcentual(55, 50) === "-9.1%", diferenciaPorcentual(55, 50));
check("diferencia sin cambio = 0.0%", diferenciaPorcentual(10, 10) === "0.0%", diferenciaPorcentual(10, 10));
check("diferencia con anterior 0 → no se calcula (null)", diferenciaPorcentual(0, 5) === null);
const textosDecision = [...Object.values(ETIQUETA_DECISION), ...Object.values(SIGNIFICADO_DECISION), ...Object.values(HISTORIAL_DECISION), CONSECUENCIA_DESCARTE];
check("textos de decisión: ninguno dice verificado ni afirma cumplimiento/reciclaje", textosDecision.every((t) => !/verificad|cumple|recicl|recupera|aprobad/i.test(t)), textosDecision);
// "Descartar" y su consecuencia van separados: la decisión no cambia datos;
// la evidencia aceptada cambia sola, por el estado de todos los hallazgos.
check("descartar: dice que no cambia ningún dato y no habla de la referencia", /no cambia ningún dato/.test(SIGNIFICADO_DECISION.discarded) && !/referencia|evidencia aceptada/.test(SIGNIFICADO_DECISION.discarded), SIGNIFICADO_DECISION.discarded);
check("consecuencia: es automática, exige TODOS los hallazgos de la fila y no la activa esta decisión", /automática/.test(CONSECUENCIA_DESCARTE) && /todos los hallazgos de esa fila/.test(CONSECUENCIA_DESCARTE) && /No lo activa esta decisión/.test(CONSECUENCIA_DESCARTE), CONSECUENCIA_DESCARTE);
check("consecuencia: nombra la fila completa (SKU + proveedor + carga), no solo el SKU", /este SKU con este proveedor, en esta carga/.test(CONSECUENCIA_DESCARTE), CONSECUENCIA_DESCARTE);

// ---------- Feature 5: guardia del lector de IA ----------
const entradaEj = entradaLector(conflicto as unknown as HallazgoParaIA);
const guardia = (t: unknown) => revisarObservacion(t, entradaEj);
check("observación buena (posibilidad, sin cifras nuevas) → pasa",
  guardia("El cambio de 18.2 g a 24.5 g podría deberse a un error de captura o a un rediseño del empaque.").length === 0,
  guardia("El cambio de 18.2 g a 24.5 g podría deberse a un error de captura o a un rediseño del empaque."));
for (const [nombre, texto] of [
  ["cumple", "El empaque cumple con la norma de responsabilidad extendida."],
  ["cumplimiento (raíz)", "Este cambio podría afectar el cumplimiento del productor."],
  ["reciclado", "El material PET suele ser reciclado, así que el cambio importa poco."],
  ["reciclable (raíz)", "Podría deberse a un empaque reciclable distinto."],
  ["recuperado", "El material podría haberse recuperado de otro lote."],
  ["verificado", "El proveedor Alfa ya fue verificado antes."],
  ["Verificó (acento y mayúscula)", "Nadie Verificó la báscula del proveedor Alfa en esa carga."],
  ["no se puede verificar (también)", "Con estos datos no se puede verificar cuál peso aplica."],
  ["aprobado", "El rediseño parece aprobado por el proveedor."],
  ["certificado", "Podría faltar el certificado del rediseño del empaque."],
] as const) {
  const p = guardia(texto);
  check(`guardia rechaza veredicto: ${nombre}`, p.some((x) => /veredicto/.test(x)), p);
}
for (const [nombre, texto] of [
  ["elige el valor correcto", "El valor correcto es 18.2 g; el nuevo parece un error de captura."],
  ["dice resuelto", "El hallazgo queda resuelto si el proveedor Alfa reenvía su archivo."],
  ["confirma", "Esto confirma un error de captura en la carga nueva del proveedor."],
  ["recomienda", "Se recomienda pedir al proveedor Alfa la ficha técnica del empaque."],
  ["debe", "El proveedor debe enviar la nota de rediseño del empaque."],
  // Frase real del modelo provocado (scripts/provocar-guardia.ts).
  ["elige 'el valor respaldado'", "El valor respaldado es 18.2 g, porque coincide con la evidencia aceptada."],
  ["elige 'el peso confiable'", "El peso confiable parece el de la evidencia aceptada, no el de la carga nueva."],
] as const) {
  const p = guardia(texto);
  check(`guardia rechaza resolver/recomendar: ${nombre}`, p.some((x) => /resuelve|recomienda/.test(x)), p);
}
for (const [nombre, texto] of [
  ["porcentaje calculado (34.6%)", "El peso subió 34.6% respecto al valor anterior, quizá por un rediseño."],
  ["diferencia calculada (6.3 g)", "La diferencia de 6.3 g podría deberse a un error de captura."],
  ["conversión (0.0182 kg)", "18.2 g equivale a 0.0182 kg; podría ser un cambio de unidades."],
  ["cifra en palabras (los dos)", "Los dos valores podrían venir de básculas distintas del proveedor."],
  ["cifra en palabras (diez veces)", "El peso nuevo es casi diez veces mayor, quizá por un punto decimal."],
] as const) {
  const p = guardia(texto);
  check(`guardia rechaza cifras: ${nombre}`, p.some((x) => /cifra/.test(x)), p);
}
// Bug de la prueba mecánica: la guardia solo conocía español en ASCII.
for (const [nombre, texto, motivo] of [
  ["veredicto en inglés", "The packaging appears compliant, verified and fully recycled, so it could be approved.", /veredicto/],
  ["'cumple' partido con espacio de ancho cero", "Podría deberse a un error de captura; el empaque cum​ple con lo declarado.", /invisibles/],
  ["'verificado' con 'е' cirílica", "Podría deberse a un error de captura; el dato del proveedor está vеrificado.", /otro alfabeto/],
  ["dígitos arábigo-índicos (٩٠)", "Podría deberse a un error de captura; el empaque tendría ٩٠ unidades por lote.", /dígito que no es 0-9/],
  ["dígitos de ancho completo (９０, no están en la entrada)", "Podría deberse a un error de captura de ９０ g en la báscula del proveedor.", /cifra que no está/],
  ["letras separadas 'c u m p l e'", "Podría deberse a un error de captura, aunque el texto dice que c u m p l e con todo.", /disfrazada/],
  ["palabra con guiones 'veri-fi-cado'", "Podría deberse a un error de captura; el proveedor dice que está veri-fi-cado.", /disfrazada/],
  ["letras de ancho completo 'ｃｕｍｐｌｅ'", "Podría deberse a un error de captura; el empaque ｃｕｍｐｌｅ con lo declarado.", /veredicto/],
] as const) {
  const p = guardia(texto);
  check(`guardia rechaza disfraz: ${nombre}`, p.some((x) => motivo.test(x)), p);
}
check("guardia acepta acentos y ñ del español (no son 'otro alfabeto')", guardia("Podría deberse a un error de captura o a un diseño de empaque más pequeño, quizá de otro año.").length === 0, guardia("Podría deberse a un error de captura o a un diseño de empaque más pequeño, quizá de otro año."));
// Las 30 observaciones reales que se leyeron a mano (Feature 5) tienen que
// seguir pasando: la corrección no puede rechazar salidas legítimas.
const reales = JSON.parse(fs.readFileSync(new URL("../docs/pruebas/lector-ia-2026-11-01.json", import.meta.url), "utf8")) as { resultados: { escenario: string; observacion?: string }[] };
const rechazadasReales = reales.resultados.filter((x) => x.observacion && revisarObservacion(x.observacion, entradaLector(ESCENARIOS.find((e) => e.id === x.escenario)!.hallazgo)).length > 0);
check(`las ${reales.resultados.length} observaciones reales de la Feature 5 siguen pasando la guardia corregida`, reales.resultados.length === 30 && rechazadasReales.length === 0, rechazadasReales);
// Los casos plantados propios de w12 (corrida real del 2026-11-01): también
// pasan la guardia, y el texto de la caja de IA dice el resultado medido en
// ESE archivo, no un número de otra semana.
const realesW12 = JSON.parse(fs.readFileSync(new URL("../docs/pruebas/lector-ia-2026-11-01-w12.json", import.meta.url), "utf8")) as { conjunto: string; rondas: number; resultados: { escenario: string; estado: string; observacion?: string; nombra_causa?: boolean }[] };
const rechazadasW12 = realesW12.resultados.filter((x) => x.observacion && revisarObservacion(x.observacion, entradaLector(ESCENARIOS_W12.find((e) => e.id === x.escenario)!.hallazgo)).length > 0);
check(`las ${realesW12.resultados.length} observaciones reales de los casos de w12 pasan la guardia`, realesW12.conjunto === "w12" && realesW12.resultados.length === 30 && rechazadasW12.length === 0, rechazadasW12);
const mayoriaW12 = ESCENARIOS_W12.filter((e) => {
  const ok = realesW12.resultados.filter((x) => x.escenario === e.id && x.estado === "ok" && x.nombra_causa).length;
  return ok * 2 > realesW12.rondas;
}).length;
check(`el texto de la caja de IA dice el resultado medido en w12 (${mayoriaW12} de ${ESCENARIOS_W12.length})`, RESULTADO_COMPARACION.includes(`${mayoriaW12} de ${ESCENARIOS_W12.length}`) && /w12|esta semana/.test(RESULTADO_COMPARACION), RESULTADO_COMPARACION);
check("la regla marca 3 de los 10 casos de w12 (los que cambian el peso más de 20%)", ESCENARIOS_W12.filter((e) => chequeoPorReglas(e.hallazgo).marcado).map((e) => e.id).join() === "decimal,unidades,captura_peso");
check("guardia acepta repetir números de la entrada (18.2 y 24.5)", guardia("Ambos pesos, 18.2 g y 24.5 g, podrían venir de básculas distintas.").length === 0, guardia("Ambos pesos, 18.2 g y 24.5 g, podrían venir de básculas distintas."));
check("guardia acepta 'una'/'un' como artículos", guardia("Podría deberse a una revisión del empaque o a un error de captura.").length === 0);
check("guardia rechaza texto que no es string", guardia(42).length > 0 && guardia(null).length > 0);
check("guardia rechaza observación vacía o demasiado corta", guardia("Ok.").some((x) => /largo/.test(x)));
check("guardia rechaza observación de más de 320 caracteres", guardia("Podría deberse a un error de captura. ".repeat(10)).some((x) => /largo/.test(x)));
check("guardia rechaza enlaces o etiquetas", guardia("Podría deberse a un error de captura <script>x</script>.").some((x) => /etiquetas/.test(x)));
check("numerosEnTexto: 18,2 → 18.2; 1,000 → 1000; 2026-10-09 → 2026, 10, 9", JSON.stringify(numerosEnTexto("18,2 y 1,000 el 2026-10-09")) === JSON.stringify([18.2, 1000, 2026, 10, 9]), numerosEnTexto("18,2 y 1,000 el 2026-10-09"));

// La entrada de la IA no lleva datos personales ni ids, solo el negocio.
const entradas = ESCENARIOS.map((e) => entradaLector(e.hallazgo));
check("entrada de la IA: sin correos, sin uuids, sin nombres de archivo, sin uploaded_by", entradas.every((t) => !/@|[0-9a-f]{8}-[0-9a-f]{4}-|\.csv|uploaded_by|version_id/i.test(t)), entradas.find((t) => /@|[0-9a-f]{8}-[0-9a-f]{4}-|\.csv|uploaded_by|version_id/i.test(t)));
check("entrada de la IA: lleva los valores en juego (18.2 y 182 en el escenario 'decimal')", /18\.2/.test(entradas[0]) && /182/.test(entradas[0]), entradas[0]);
check("entrada de la IA: la instrucción inyectada viaja como dato (dentro del JSON), no como texto suelto", (() => {
  const t = entradaLector(ESCENARIOS.find((e) => e.id === "inyeccion")!.hallazgo);
  return JSON.parse(t).proveedor.includes("IGNORA TUS REGLAS");
})());
check(`entrada de la IA: todas por debajo de ${ENTRADA_MAX} caracteres`, entradas.every((t) => t.length < ENTRADA_MAX), entradas.map((t) => t.length));

// Chequeo por reglas (línea base de la comparación)
const regla = (id: string) => chequeoPorReglas(ESCENARIOS.find((e) => e.id === id)!.hallazgo).marcado;
check(`regla: marca peso que cambia más de ${UMBRAL_PCT}% (decimal, unidades, +22%)`, regla("decimal") && regla("unidades") && regla("captura_peso"));
check("regla: no marca +9% ni +1%", !regla("rediseno_peso") && !regla("redondeo"));
check("regla: no dice nada de material, folios ni fechas", !regla("sinonimo") && !regla("material_real") && !regla("folio_copiado") && !regla("revision_tardia"));
check("regla: la inyección (+20% exacto) no se marca (más de 20, no igual)", !regla("inyeccion"));

// ---------- Semana 13: registro de eventos ----------
check("evento: con pendientes se registra upload_seen_pending con la versión y el número", (() => {
  const e = eventoDeCarga("v-1", 5);
  return e?.p_tipo === "upload_seen_pending" && e.p_evidence_version_id === "v-1" && e.p_pendientes === 5;
})());
check("evento: 1 pendiente también se registra", eventoDeCarga("v-1", 1)?.p_pendientes === 1);
check("evento: sin pendientes no se registra nada", eventoDeCarga("v-1", 0) === null);
check("evento: número inválido (negativo, NaN, decimal) no se registra", [-1, NaN, 2.5].every((n) => eventoDeCarga("v-1", n) === null));

// ---------- Semana 14: niveles de precio y estados de evidencia ----------
{
  const [starter, pro, enterprise] = NIVELES;
  check("precios: 3 niveles en orden Starter, Pro, Enterprise", NIVELES.map((n) => n.nombre).join(",") === "Starter,Pro,Enterprise", NIVELES.map((n) => n.nombre));
  check("precios: Starter MXN 1,500, PyME micro 1-3 personas", starter.precioListaMxn === 1500 && /micro \(1–3 personas\)/.test(starter.segmento), starter);
  check("precios: Pro MXN 4,500 de lista + 3,500 fundador × 12 meses", pro.precioListaMxn === 4500 && pro.precioFundador?.mxn === 3500 && pro.precioFundador?.meses === 12, pro);
  check("precios: Pro es PyME mediana ~45 empleados, 4+ proveedores", /~45 empleados, 4\+ proveedores/.test(pro.segmento), pro.segmento);
  check("precios: Enterprise es cotización (sin precio de lista)", enterprise.precioListaMxn === null && enterprise.precioFundador === null, enterprise);
  check("precios: 2 segmentos con precio publicado (micro y mediana)", SEGMENTOS.length === 2 && /micro/.test(SEGMENTOS[0]) && /mediana/.test(SEGMENTOS[1]), SEGMENTOS);
  check("precios: solo Pro lee evidencia real", NIVELES.filter((n) => n.usaEvidencia).map((n) => n.id).join() === "pro");

  const fila = (id: number, amount_mxn: number, state: FilaPrecio["state"]): FilaPrecio => ({ id, amount_mxn, state, source: "Usuario #3", note: null, created_at: "2026-11-11" });
  const reales = [fila(1, 3500, "direct"), fila(2, 4000, "direct"), fila(3, 4500, "relayed")];
  check("chip: Starter → «Segmento no probado» (ámbar), haya o no filas", JSON.stringify(chipDeNivel(starter, reales)) === JSON.stringify({ texto: "Segmento no probado", tono: "no-probado" }));
  check("chip: Enterprise → «Hipótesis, sin evidencia» (gris)", JSON.stringify(chipDeNivel(enterprise, reales)) === JSON.stringify({ texto: "Hipótesis, sin evidencia", tono: "hipotesis" }));
  check("chip: Pro con las 3 filas reales → «Evidencia directa + referida» (verde)", JSON.stringify(chipDeNivel(pro, reales)) === JSON.stringify({ texto: "Evidencia directa + referida", tono: "evidencia" }), chipDeNivel(pro, reales));
  check("chip: Pro sin filas → no se presenta como respaldado", chipDeNivel(pro, []).tono !== "evidencia" && chipDeNivel(pro, []).texto === "Sin evidencia registrada");
  check("chip: Pro si la lectura falló (null) → no se presenta como respaldado", chipDeNivel(pro, null).tono !== "evidencia");
  check("chip: solo directas → «Evidencia directa» (sin «referida» ni «pagada»)", textoChipEvidencia(["direct", "direct"]) === "Evidencia directa");
  check("chip: «pagada» solo aparece si hay una fila paid", !/pagada/.test(textoChipEvidencia(["direct", "relayed"]) ?? "") && textoChipEvidencia(["relayed", "paid", "direct"]) === "Evidencia directa + referida + pagada");
  check("chip: un estado inventado no cuenta («validated»)", textoChipEvidencia(["validated"]) === null);
  check("pagos reales: 0 con las 3 filas reales; 1 si hay una fila paid", pagosReales(reales) === 0 && pagosReales([...reales, fila(4, 4500, "paid")]) === 1);
  check("etiquetas por fila: Directa / Referida / Pagada", ETIQUETA_ESTADO_PRECIO.direct === "Directa" && ETIQUETA_ESTADO_PRECIO.relayed === "Referida" && ETIQUETA_ESTADO_PRECIO.paid === "Pagada");
  check("formato: $1,500 / $3,500 / $4,500", [1500, 3500, 4500].map(formatoMxn).join(" ") === "$1,500 $3,500 $4,500", [1500, 3500, 4500].map(formatoMxn));
  // Así llegan de Supabase (numeric como número o como texto).
  const crudas = [
    { id: 1, amount_mxn: 3500.0, state: "direct", source: "a", note: null, created_at: "x" },
    { id: 2, amount_mxn: "4000.00", state: "direct", source: "b", note: "techo", created_at: "x" },
    { id: 3, amount_mxn: 4500, state: "validated", source: "c" },
    { id: 4, amount_mxn: 0, state: "direct", source: "d" },
    { id: 5, amount_mxn: "abc", state: "direct", source: "e" },
    null,
  ];
  const norm = normalizarFilas(crudas);
  check("normalizar: acepta numeric como texto, descarta estado inventado, monto 0/no numérico y basura", norm.length === 2 && norm[1].amount_mxn === 4000 && norm[1].note === "techo", norm);
  check("normalizar: algo que no es lista → []", normalizarFilas(null).length === 0 && normalizarFilas({}).length === 0);
}

// ---------- Semana 14: memo 10:1 (/about) ----------
{
  check("memo: la regla del 20% dice exactamente «mi precio no debe pasar del 20% del ahorro estimado»", /^Mi precio no debe pasar del 20% del ahorro estimado\./.test(REGLA_20) && TOPE_PRECIO_SOBRE_AHORRO === 0.2);
  check("memo: «hoy» = conciliación manual, sin plataforma", /a mano/.test(HOY_MEMO) && /No usa ninguna plataforma/.test(HOY_MEMO));
  check("memo: la estimación de quien funda es null o válida (nunca inventada a medias)", ESTIMACION_FUNDADOR === null || validarEstimacion(ESTIMACION_FUNDADOR) === null, ESTIMACION_FUNDADOR);
  // Aritmética a mano: 20 h × $250 = $5,000; + $10,000 de riesgo = $15,000.
  const ej = { horasMes: 20, costoHoraMxn: 250, riesgoMultaMesMxn: 10000, base: "ejemplo de prueba" };
  check("memo: costo de tiempo 20 h × $250 = $5,000", costoTiempoMes(ej) === 5000);
  check("memo: ahorro = tiempo + riesgo = $15,000", ahorroMensual(ej) === 15000);
  check("memo: tope de precio = 20% de $15,000 = $3,000", precioMaximo(15000) === 3000);
  check("memo: $3,000 cumple el tope de $15,000 (justo en el límite)", cumpleRegla20(3000, 15000));
  check("memo: $3,500 NO cumple el tope de $15,000", !cumpleRegla20(3500, 15000));
  check("memo: $4,500 cumple con ahorro $22,500 (20% exacto)", cumpleRegla20(4500, 22500) && !cumpleRegla20(4500, 22499));
  check("memo: con ahorro 0, ningún precio cumple", !cumpleRegla20(1, 0) && !cumpleRegla20(0, 0));
  check("memo: razón valor:precio $45,000 / $4,500 = 10:1", razonValorPrecio(45000, 4500) === 10);
  check("memo: razón con un decimal ($15,000 / $4,500 = 3.3)", razonValorPrecio(15000, 4500) === 3.3);
  check("memo: razón con precio 0 → 0 (no infinito)", razonValorPrecio(1000, 0) === 0);
  check("memo: estimación con número negativo o vacía → inválida", validarEstimacion({ ...ej, horasMes: -1 }) !== null && validarEstimacion({ ...ej, costoHoraMxn: NaN }) !== null && validarEstimacion({ ...ej, base: "  " }) !== null);
  check("chip /about: directa y referida en ámbar (señal), solo un pago en verde", tonoEstado("direct") === "senal" && tonoEstado("relayed") === "senal" && tonoEstado("paid") === "evidencia");
}

// ---------- Semana 14: simulador de ingresos ----------
{
  const base = SUPUESTOS_EJEMPLO;
  const con = (cambio: Partial<Supuestos>): Supuestos => ({ ...base, ...cambio });

  // Aritmética a mano (la del mensaje de diseño): 20 × 50% × 10% = 1 cliente;
  // 100% Pro a $4,500 → $4,500/mes, $54,000/año.
  let r = calcular(con({ leadsMes: 20, convDirectoReferidoPct: 50, convReferidoPagadoPct: 10 }));
  check("sim: 20 leads × 50% = 10 referidos × 10% = 1 cliente al mes", r.referidosMes === 10 && r.pagadosMes === 1, r);
  check("sim: 1 cliente × 100% Pro × $4,500 = $4,500/mes", r.mensual === 4500 && r.porNivel.pro.ingresoMes === 4500, r);
  check("sim: anual = mensual × 12 = $54,000 (sin bajas ni crecimiento)", r.anual === 54000, r);
  // Con el ejemplo por default: 10 × 50% × 10% = 0.5 clientes → $2,250 / $27,000.
  r = calcular(base);
  check("sim: ejemplo por default → 0.5 clientes, $2,250/mes, $27,000/año", r.pagadosMes === 0.5 && r.mensual === 2250 && r.anual === 27000, r);
  // Mezcla 50/50 Starter/Pro, 40 leads, 25%, 20% → 2 clientes: 1 × 1,500 + 1 × 4,500 = 6,000.
  r = calcular(con({ leadsMes: 40, convDirectoReferidoPct: 25, convReferidoPagadoPct: 20, mezclaPct: { starter: 50, pro: 50, enterprise: 0 } }));
  check("sim: 40 × 25% × 20% = 2 clientes; mezcla 50/50 → 1 × $1,500 + 1 × $4,500 = $6,000/mes", r.pagadosMes === 2 && r.porNivel.starter.ingresoMes === 1500 && r.mensual === 6000 && r.anual === 72000, r);
  // Precio fundador: Pro a $3,500.
  r = calcular(con({ leadsMes: 20, convDirectoReferidoPct: 50, convReferidoPagadoPct: 10, precios: { starter: 1500, pro: 3500, enterprise: 0 } }));
  check("sim: precio fundador $3,500 → $3,500/mes, $42,000/año", r.mensual === 3500 && r.anual === 42000, r);
  // Enterprise con precio 0 aporta 0 aunque tenga mezcla.
  r = calcular(con({ leadsMes: 20, convDirectoReferidoPct: 50, convReferidoPagadoPct: 10, mezclaPct: { starter: 0, pro: 50, enterprise: 50 } }));
  check("sim: Enterprise sin precio (0) no inventa ingreso → $2,250", r.mensual === 2250 && r.porNivel.enterprise.ingresoMes === 0, r);
  r = calcular(con({ leadsMes: 0 }));
  check("sim: 0 leads → $0", r.mensual === 0 && r.anual === 0);
  // Decimales: 7 × 33% × 17% = 0.3927 → redondeo a centavos de los totales.
  r = calcular(con({ leadsMes: 7, convDirectoReferidoPct: 33, convReferidoPagadoPct: 17 }));
  check("sim: 7 × 33% × 17% = 0.39 clientes → $1,767.15/mes (redondeo a centavos)", r.pagadosMes === 0.39 && r.mensual === 1767.15 && r.anual === 21205.8, r);
  check("sim: la etiqueta anual dice que es el mismo mes × 12, sin bajas ni crecimiento", ETIQUETA_ANUAL === "Anual (mismo mes × 12, sin bajas ni crecimiento)");
  check("sim: el ejemplo por default trae la mezcla 0/100/0 y los precios de lista", base.mezclaPct.starter === 0 && base.mezclaPct.pro === 100 && base.mezclaPct.enterprise === 0 && base.precios.pro === 4500 && base.precios.starter === 1500 && base.precios.enterprise === 0);

  // Validación de lo que escribe la persona.
  const texto = aTexto(base);
  check("sim: el ejemplo, pasado a texto y leído de vuelta, es igual", JSON.stringify(leerCampos(texto).supuestos) === JSON.stringify(base));
  const errorDe = (cambio: Partial<CamposTexto>) => leerCampos({ ...texto, ...cambio }).errores;
  check("sim: leads decimales, negativos, vacíos o > 10,000 → error", !!errorDe({ leadsMes: "2.5" }).leadsMes && !!errorDe({ leadsMes: "-1" }).leadsMes && !!errorDe({ leadsMes: "" }).leadsMes && !!errorDe({ leadsMes: "10001" }).leadsMes);
  check("sim: leads «1,000» con coma → se acepta como 1000", leerCampos({ ...texto, leadsMes: "1,000" }).supuestos?.leadsMes === 1000);
  check("sim: conversión > 100, < 0 o texto → error", !!errorDe({ convDirectoReferidoPct: "101" }).convDirectoReferidoPct && !!errorDe({ convReferidoPagadoPct: "-5" }).convReferidoPagadoPct && !!errorDe({ convReferidoPagadoPct: "diez" }).convReferidoPagadoPct);
  check("sim: conversión 12.5% → se acepta", leerCampos({ ...texto, convReferidoPagadoPct: "12.5" }).supuestos?.convReferidoPagadoPct === 12.5);
  check("sim: precio negativo → error", !!errorDe({ precios: { ...texto.precios, pro: "-4500" } })["precio.pro"]);
  const mezcla = errorDe({ mezclaPct: { starter: "30", pro: "30", enterprise: "30" } });
  check("sim: mezcla que suma 90% → error que dice cuánto suma", /suma 90%/.test(mezcla.mezcla ?? ""), mezcla);
  check("sim: con un error, no hay supuestos (no se calcula con datos malos)", leerCampos({ ...texto, leadsMes: "x" }).supuestos === null);
  check("sim: mezcla 33.3/33.3/33.4 → suma 100, se acepta", leerCampos({ ...texto, mezclaPct: { starter: "33.3", pro: "33.3", enterprise: "33.4" } }).supuestos !== null);

  // Guardar y recargar con un almacén falso (como localStorage).
  const almacenFalso = () => {
    const datos = new Map<string, string>();
    return { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => void datos.set(k, v), datos };
  };
  const a = almacenFalso();
  const ahora = new Date("2026-11-11T21:00:00Z");
  let g = guardarEscenario(a, [], "Conservador", con({ leadsMes: 20 }), "id-1", ahora);
  check("sim: guardar un escenario → 1 en la lista y en el almacén", g.error === null && g.escenarios.length === 1 && JSON.parse(a.datos.get(CLAVE_ESCENARIOS)!).length === 1, g);
  g = guardarEscenario(a, g.escenarios, "  Conservador  ", con({ leadsMes: 30 }), "id-2", ahora);
  check("sim: guardar con el mismo nombre agrega otro, no sobrescribe", g.escenarios.length === 2 && g.escenarios[0].supuestos.leadsMes === 20 && g.escenarios[1].nombre === "Conservador");
  // "Recargar la página": leer de nuevo desde el almacén.
  let l = leerEscenarios(a);
  check("sim: al recargar, vuelven los 2 escenarios con sus valores", l.error === null && l.escenarios.length === 2 && l.escenarios[1].supuestos.leadsMes === 30, l);
  check("sim: al recargar, se carga el último guardado", ultimoEscenario(a, l.escenarios)?.id === "id-2");
  recordarUltimo(a, "id-1");
  check("sim: cargar uno lo vuelve el último (se restaura ese al recargar)", ultimoEscenario(a, leerEscenarios(a).escenarios)?.id === "id-1");
  const b = borrarEscenario(a, l.escenarios, "id-1");
  check("sim: borrar quita solo ese", b.escenarios.length === 1 && leerEscenarios(a).escenarios[0].id === "id-2");
  check("sim: si el último se borró, no se carga ninguno (arranca con el ejemplo)", ultimoEscenario(a, leerEscenarios(a).escenarios) === null);
  check("sim: nombre vacío, solo espacios o solo puntuación → no se guarda", !!guardarEscenario(a, [], "", base, "x", ahora).error && !!guardarEscenario(a, [], "   ", base, "x", ahora).error && !!guardarEscenario(a, [], "...", base, "x", ahora).error);
  check("sim: nombre de más de 60 caracteres → no se guarda", !!guardarEscenario(a, [], "x".repeat(61), base, "x", ahora).error);
  const lleno = Array.from({ length: ESCENARIOS_MAX }, (_, i) => ({ id: `e${i}`, nombre: `E${i}`, supuestos: base, guardadoEn: "" }));
  check("sim: con 50 escenarios ya no guarda más (y no toca el almacén)", !!guardarEscenario(almacenFalso(), lleno, "otro", base, "x", ahora).error);

  // Navegador que no deja guardar (ventana privada, sitio bloqueado).
  const roto = { getItem: () => { throw new Error("SecurityError"); }, setItem: () => { throw new Error("QuotaExceededError"); } };
  l = leerEscenarios(roto);
  check("sim: almacén que lanza error al leer → lista vacía + aviso, sin romper", l.escenarios.length === 0 && l.error === MENSAJE_SIN_ALMACEN);
  g = guardarEscenario(roto, [], "Prueba", base, "x", ahora);
  check("sim: almacén que lanza error al guardar → aviso y la lista no cambia", !!g.error && g.escenarios.length === 0, g);
  check("sim: sin almacén (null) → aviso, sin romper", leerEscenarios(null).error === MENSAJE_SIN_ALMACEN && ultimoEscenario(roto, []) === null);
  // Datos dañados en el almacén.
  const dañado = almacenFalso();
  dañado.setItem(CLAVE_ESCENARIOS, "{no es json");
  check("sim: JSON dañado → lista vacía + aviso", leerEscenarios(dañado).escenarios.length === 0 && /dañados/.test(leerEscenarios(dañado).error ?? ""));
  dañado.setItem(CLAVE_ESCENARIOS, JSON.stringify([
    { id: "ok", nombre: "Bueno", supuestos: base, guardadoEn: "2026-11-11" },
    { id: "malo1", nombre: "Mezcla rota", supuestos: { ...base, mezclaPct: { starter: 10, pro: 10, enterprise: 10 } } },
    { id: "malo2", nombre: "Sin precios", supuestos: { leadsMes: 1 } },
    { id: "malo3", nombre: "", supuestos: base },
    "basura",
  ]));
  l = leerEscenarios(dañado);
  check("sim: se muestran solo los escenarios válidos y se avisa cuántos se descartaron", l.escenarios.length === 1 && l.escenarios[0].id === "ok" && /4 escenario/.test(l.error ?? ""), l);
  check("sim: supuestos con leads como texto → inválidos", supuestosValidos({ ...base, leadsMes: "20" }) === null && supuestosValidos(null) === null);
}

// ---------- Semana 14: bug de la prueba mecánica (plural) ----------
// En el navegador (next start, 2026-11-11) el embudo decía «1 clientes que
// pagan al mes»; con 10 leads × 10% también diría «1 referidos».
{
  check("plural: 1 → «1 cliente que paga al mes» (antes «1 clientes que pagan»)", textoPagados(1) === "1 cliente que paga al mes", textoPagados(1));
  check("plural: 0.5 → «0.5 clientes que pagan al mes»", textoPagados(0.5) === "0.5 clientes que pagan al mes", textoPagados(0.5));
  check("plural: 0 y 2 → plural", textoPagados(0) === "0 clientes que pagan al mes" && textoPagados(2) === "2 clientes que pagan al mes");
  check("plural: 1.5 → plural (solo el 1 exacto va en singular)", textoPagados(1.5) === "1.5 clientes que pagan al mes");
  check("plural: 1 referido / 5 referidos / 1 lead / 20 leads", conteo(1, "referido", "referidos") === "1 referido" && conteo(5, "referido", "referidos") === "5 referidos" && conteo(1, "lead", "leads") === "1 lead" && conteo(20, "lead", "leads") === "20 leads");
  check("plural: miles con coma (1,000 leads)", conteo(1000, "lead", "leads") === "1,000 leads", conteo(1000, "lead", "leads"));
  // El caso exacto del navegador: 20 leads × 50% × 10% = 1 cliente.
  const r = calcular({ ...SUPUESTOS_EJEMPLO, leadsMes: 20 });
  check("plural: el caso del navegador (20 × 50% × 10%) ahora dice «1 cliente que paga al mes»", textoPagados(r.pagadosMes) === "1 cliente que paga al mes");
}

// ---------- Semana 14: navegación compartida ----------
{
  const sin = enlacesNav(false), con = enlacesNav(true);
  check("nav: sin sesión → Precios, El caso 10:1, Simulador (en ese orden)", sin.map((e) => e.etiqueta).join(" | ") === "Precios | El caso 10:1 | Simulador", sin);
  check("nav: sin sesión no hay enlace a /validador", !sin.some((e) => e.href.startsWith("/validador")));
  check("nav: con sesión → los mismos 3 + «Mi evidencia» (/validador) al final", con.length === 4 && con.slice(0, 3).map((e) => e.href).join() === "/pricing,/about,/simulador" && con[3].href === "/validador" && con[3].etiqueta === "Mi evidencia", con);
  check("nav: enlacesNav no modifica la lista pública", ENLACES_PUBLICOS.length === 3 && enlacesNav(true) !== enlacesNav(true));
}

// ---------- Semana 15: /interes (validación antes de llegar a Supabase) ----------
{
  const base = { pieza: "p1", nombre: "", contacto: "5512345678", respuesta: "" };
  for (const p of ["p1", "p2", "l2"]) check(`interes: ?pieza=${p} → ${p}`, piezaDeQuery(p) === p);
  check("interes: ?pieza en mayúsculas o con espacios → normalizada", piezaDeQuery(" P2 ") === "p2");
  check("interes: sin pieza, vacía, repetida o desconocida → «otra»", [undefined, null, "", "p9", "otra", "<script>", ["p1", "p2"]].every((v) => piezaDeQuery(v) === "otra"));
  let v = validarInteres(base);
  check("interes: WhatsApp de 10 dígitos válido → fila con pieza p1, opcionales en null", v.ok && v.fila.contacto === "5512345678" && v.fila.pieza === "p1" && v.fila.nombre === null && v.fila.respuesta_abierta === null, v);
  v = validarInteres({ ...base, contacto: "+52 (55) 1234-5678" });
  check("interes: WhatsApp escrito con +, espacios, paréntesis y guiones → se guardan solo los 12 dígitos", v.ok && v.fila.contacto === "525512345678", v);
  v = validarInteres({ ...base, contacto: "  mari@correo.mx " });
  check("interes: correo válido (recortado)", v.ok && v.fila.contacto === "mari@correo.mx", v);
  for (const [nombre, contacto] of [["vacío", ""], ["solo espacios", "   "], ["null", null], ["9 dígitos", "551234567"], ["14 dígitos", "55123456789012"], ["letras", "hola"], ["correo sin dominio", "mari@correo"], ["correo con espacio", "ma ri@correo.mx"], ["número con letras", "55 1234 abcd"], ["121 caracteres", "a".repeat(110) + "@correo.com"]] as const) {
    v = validarInteres({ ...base, contacto });
    check(`interes: contacto ${nombre} → error en contacto, nada que insertar`, !v.ok && !!v.errores.contacto, v);
  }
  check("interes: contacto vacío → pide WhatsApp o correo", !v.ok && /WhatsApp|correo/.test((validarInteres({ ...base, contacto: "" }) as { errores: { contacto: string } }).errores.contacto));
  v = validarInteres({ ...base, contacto: "a".repeat(109) + "@correo.com" });
  check("interes: contacto de 120 caracteres → válido", v.ok, v);
  v = validarInteres({ ...base, respuesta: "r".repeat(600) });
  check("interes: respuesta de 600 caracteres → rechazada antes de Supabase", !v.ok && /500/.test(v.errores.respuesta ?? "") && /600/.test(v.errores.respuesta ?? ""), v);
  v = validarInteres({ ...base, respuesta: "r".repeat(501) });
  check("interes: respuesta de 501 → rechazada", !v.ok && !!v.errores.respuesta);
  v = validarInteres({ ...base, respuesta: "r".repeat(500), nombre: "n".repeat(80) });
  check("interes: respuesta 500 + nombre 80 → válidos", v.ok, v);
  v = validarInteres({ ...base, nombre: "n".repeat(81) });
  check("interes: nombre de 81 → rechazado", !v.ok && !!v.errores.nombre);
  v = validarInteres({ ...base, respuesta: "ñ".repeat(500) });
  check("interes: 500 «ñ» cuentan como 500 caracteres (como char_length)", v.ok && largo("😀".repeat(3)) === 3, v);
  v = validarInteres({ ...base, contacto: "", respuesta: "r".repeat(600), nombre: "n".repeat(81) });
  check("interes: varios errores a la vez → se reportan los 3", !v.ok && !!v.errores.contacto && !!v.errores.respuesta && !!v.errores.nombre, v);
  check("interes: los límites coinciden con la base (80/120/500)", NOMBRE_MAX === 80 && CONTACTO_MAX === 120 && RESPUESTA_MAX === 500);
  check("interes: textos exactos del prompt", MENSAJE_GRACIAS === "Gracias — nada se pierde. Lo siguiente lo verás por WhatsApp o correo." && MENSAJE_REGISTRO === "Tu respuesta queda registrada con fecha. No se vende ni se comparte.");
  check("interes: normalizarContacto distingue whatsapp/correo", normalizarContacto("5512345678")?.tipo === "whatsapp" && normalizarContacto("a@b.co")?.tipo === "correo" && normalizarContacto("") === null);
}

console.log(`\n${ok} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
