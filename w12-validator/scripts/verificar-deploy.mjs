// Verificación de un deploy desde FUERA, sin sesión ni cookies (como el
// profesor en una ventana de incógnito).
// Uso: npm run verificar:deploy -- https://www.packvalidator.online
// Sale con código 1 si algún chequeo falla.

const base = (process.argv[2] ?? "").replace(/\/$/, "");
let ok = 0, fail = 0;
function check(nombre, cond, detalle = "") {
  if (cond) { ok++; console.log(`OK     ${nombre}`); }
  else { fail++; console.log(`FALLA  ${nombre} ${detalle}`); }
}

if (!/^https:\/\/[^\s/]+$/.test(base)) {
  console.log("Uso: npm run verificar:deploy -- https://<dominio>");
  process.exit(1);
}

const pedir = (ruta) => fetch(base + ruta, { redirect: "manual", headers: { "user-agent": "verificar-deploy" } });
const texto = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
// Nada que parezca una llave secreta en lo que ve alguien sin sesión.
const FUGA = /sk-ant-|service_role|SUPABASE_SERVICE_ROLE_KEY|ANTHROPIC_API_KEY/;

const home = await pedir("/");
const htmlHome = await home.text();
check("/ (home pública) responde 200 sin sesión", home.status === 200, `(${home.status})`);
check("/ muestra la cláusula de sombra", /Validator no certifica cumplimiento ni reciclaje/.test(texto(htmlHome)));
check("/ no filtra llaves secretas", !FUGA.test(htmlHome));
check("/ enlaza a /pricing y /about (semana 14)", /href="\/pricing"/.test(htmlHome) && /href="\/about"/.test(htmlHome));

const login = await pedir("/login");
const htmlLogin = await login.text();
check("/login responde 200 sin sesión", login.status === 200, `(${login.status})`);
check("/login no redirige al muro de Vercel (Deployment Protection apagado)", !/vercel\.com\/(sso-api|login)/.test(login.headers.get("location") ?? ""), login.headers.get("location") ?? "");
check("/login muestra el aviso de datos simulados y la cláusula de sombra", /Datos simulados/.test(texto(htmlLogin)) && /Validator no certifica cumplimiento ni reciclaje/.test(texto(htmlLogin)));
check("/login no filtra llaves secretas", !FUGA.test(htmlLogin));

const pricing = await pedir("/pricing");
const htmlPricing = await pricing.text();
const tPricing = texto(htmlPricing);
check("/pricing (pública) responde 200 sin sesión", pricing.status === 200, `(${pricing.status})`);
check("/pricing muestra Starter, Pro y Enterprise", /Starter/.test(tPricing) && /\bPro\b/.test(tPricing) && /Enterprise/.test(tPricing));
check("/pricing muestra los 3 estados: no probado, evidencia directa + referida, hipótesis", /Segmento no probado/.test(tPricing) && /Evidencia directa \+ referida/.test(tPricing) && /Hipótesis, sin evidencia/.test(tPricing));
check("/pricing muestra el precio fundador junto al de lista", /\$3,500\/mes × 12 meses/.test(tPricing) && /\$4,500/.test(tPricing));
check("/pricing no dice «pagada» (no hay pagos reales)", !/[Pp]agada/.test(tPricing));
check("/pricing muestra la cláusula de sombra", /Validator no certifica cumplimiento ni reciclaje/.test(tPricing));
check("/pricing no filtra llaves secretas", !FUGA.test(htmlPricing));

const about = await pedir("/about");
const htmlAbout = await about.text();
const tAbout = texto(htmlAbout);
check("/about (pública) responde 200 sin sesión", about.status === 200, `(${about.status})`);
check("/about muestra las 3 cifras reales: $3,500, $4,000 y $4,500 /mes", /\$3,500\/mes/.test(tAbout) && /\$4,000\/mes/.test(tAbout) && /\$4,500\/mes/.test(tAbout));
check("/about muestra cada estado (Directa, Referida) y su fuente", /Directa/.test(tAbout) && /Referida/.test(tAbout) && /Fuente: Usuario #3, Week 13 user session/.test(tAbout) && /Fuente: Usuario #3, Week 14 follow-up session/.test(tAbout));
check("/about muestra la línea $0 pagada (ningún pago real)", /\$0 Pagada Ningún pago real todavía/.test(tAbout));
check("/about muestra la regla del 20%", /Mi precio no debe pasar del 20% del ahorro estimado/.test(tAbout));
check("/about no promedia las cifras ($4,000 aparece una sola vez)", (tAbout.match(/\$4,000/g) ?? []).length === 1);
check("/about muestra la cláusula de sombra", /Validator no certifica cumplimiento ni reciclaje/.test(tAbout));
check("/about no filtra llaves secretas", !FUGA.test(htmlAbout));

// El simulador se renderiza solo en el navegador (lee localStorage): desde
// fuera se revisa lo que arma el servidor, no las cajas de supuestos.
const sim = await pedir("/simulador");
const htmlSim = await sim.text();
const tSim = texto(htmlSim);
check("/simulador (pública) responde 200 sin sesión", sim.status === 200, `(${sim.status})`);
check("/simulador dice que es una proyección y recuerda la evidencia real (0 pagos)", /Simulador de ingresos/.test(tSim) && /Evidencia real hoy: 0 pagos\. Esto es una proyección\./.test(tSim));
check("/simulador muestra la cláusula de sombra", /Validator no certifica cumplimiento ni reciclaje/.test(tSim));
check("/simulador no filtra llaves secretas", !FUGA.test(htmlSim));

// Encabezado compartido (app/layout.tsx): en cada página, con "Validator"
// → home, Precios, El caso 10:1 y Simulador. Sin sesión NO aparece "Mi
// evidencia" (/validador); con sesión lo revisa Gonzalo en producción.
function navegacion(html) {
  const m = html.match(/<header[^>]*data-encabezado-sitio[^>]*>([\s\S]*?)<\/header>/);
  if (!m) return { ok: false, detalle: "(sin encabezado compartido)" };
  const h = m[1];
  const faltan = [['href="/"', "Validator"], ['href="/pricing"', "Precios"], ['href="/about"', "El caso 10:1"], ['href="/simulador"', "Simulador"]]
    .filter(([href, etiqueta]) => !h.includes(href) || !h.includes(etiqueta)).map(([href]) => href);
  const conPanel = h.includes('href="/validador"');
  return { ok: faltan.length === 0 && !conPanel, detalle: `(faltan: ${faltan.join(", ") || "nada"}; enlace a /validador sin sesión: ${conPanel})` };
}
for (const [ruta, html] of [["/", htmlHome], ["/pricing", htmlPricing], ["/about", htmlAbout], ["/simulador", htmlSim], ["/login", htmlLogin]]) {
  const n = navegacion(html);
  check(`${ruta} muestra la navegación compartida (inicio, Precios, El caso 10:1, Simulador; sin «Mi evidencia» sin sesión)`, n.ok, n.detalle);
}

// Semana 15: /interes, pública, destino de P1/P2/L2.
const valorPieza = (html) => html.match(/<input[^>]*type="hidden"[^>]*name="pieza"[^>]*value="([^"]*)"/)?.[1] ?? html.match(/<input[^>]*name="pieza"[^>]*type="hidden"[^>]*value="([^"]*)"/)?.[1] ?? null;
const interes = await pedir("/interes");
const htmlInteres = await interes.text();
const tInteres = texto(htmlInteres);
check("/interes (pública) responde 200 sin sesión, sin redirigir a /login", interes.status === 200, `(${interes.status} → ${interes.headers.get("location") ?? ""})`);
check("/interes muestra el formulario (contacto + respuesta abierta + Enviar)", /WhatsApp o correo/.test(tInteres) && /¿Cómo concilias esto hoy\?/.test(tInteres) && /Enviar/.test(tInteres));
check("/interes dice que la respuesta queda registrada y no se vende", /Tu respuesta queda registrada con fecha\. No se vende ni se comparte\./.test(tInteres));
check("/interes NO muestra el banner de datos simulados (el formulario es real)", !/Datos simulados/.test(tInteres));
check("/interes no filtra llaves secretas", !FUGA.test(htmlInteres));
check("/interes sin ?pieza → campo oculto «otra»", valorPieza(htmlInteres) === "otra", valorPieza(htmlInteres));
for (const p of ["p1", "p2", "l2"]) {
  const v = valorPieza(await (await pedir(`/interes?pieza=${p}`)).text());
  check(`/interes?pieza=${p} → campo oculto «${p}»`, v === p, v);
}
const vRara = valorPieza(await (await pedir(`/interes?pieza=%3Cscript%3E`)).text());
check("/interes?pieza=<script> → campo oculto «otra»", vRara === "otra", vRara);

for (const ruta of ["/validador", "/onboarding"]) {
  const res = await pedir(ruta);
  const destino = res.headers.get("location") ?? "";
  check(`${ruta} sin sesión redirige a /login`, res.status >= 300 && res.status < 400 && /\/login$/.test(destino), `(${res.status} → ${destino})`);
}

const noExiste = await pedir("/esta-ruta-no-existe");
check("una ruta inexistente no da error 500", noExiste.status < 500, `(${noExiste.status})`);

console.log(`\n${ok} OK, ${fail} FALLA — ${base}`);
if (fail > 0) process.exit(1);
