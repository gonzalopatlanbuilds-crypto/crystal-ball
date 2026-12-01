# Registro de afirmaciones — Week 15 (Distribution)

Compuerta de publicación: ninguna pieza se publica si una afirmación que usa no tiene fila aquí. Las afirmaciones "Suposición" nunca se publican. Nada (pago, cliente, alianza) sube una etiqueta de n=1 a "general".

| ID | Afirmación (texto exacto usado en una pieza) | Etiqueta | Fuente | Fecha | Caduca |
|----|---|---|---|---|---|
| C1 | "Hoy concilias la evidencia de empaque de tus proveedores entre WhatsApp y Excel" | Observado en 1 empresa (n=1) | Usuario #3, sesiones Semana 13-14, confirmado de nuevo en conversación Semana 15 | 2026-11-19 | 2026-12-19 |
| C2 | "Validator keeps every uploaded supplier file and pricing-evidence row as a permanent, dated, attributed record that customers cannot edit or delete. The operator can, and today that is a documented limitation." | Verificado en el producto — triggers confirmados en vivo (pg_trigger, 1 dic 2026); comportamiento de bloqueo probado en producción semanas 11-14 y en la suite local 29 nov 2026 (no reprobado en vivo con usuario autenticado desde semana 14) | evidence_versions_sin_update_delete, evidence_versions_sin_truncate, pricing_evidence_sin_update_delete, pricing_evidence_sin_truncate — las cuatro `tgenabled = 'O'` en pg_trigger consultado en vivo 1 dic 2026; intento anon-key (401, sin GRANT) mismo día; interes_distribucion confirmado sin triggers, por diseño | 2026-12-01 | — (vigente mientras el feature exista; reverificar en vivo con usuario autenticado si cambia el esquema) |
| C3 | "El reglamento de la Ley General de Economía Circular sigue sin confirmarse publicado" | Fuente pública | Búsqueda web Nov 19 2026: guía actualizada (oct 2026) y despacho legal (13 oct 2026) sin confirmación posterior; verificar DOF antes de cada uso | 2026-11-19 | 2026-12-19 (reverificar DOF) |
| C4 | "Lo probamos con una empresa" | Observado en 1 empresa (n=1) | Usuario #3 — **pendiente autorización explícita para usar esta frase en una pieza pública** | — | — |
| C5 | "No certificamos cumplimiento legal, conciliamos evidencia" | Verificado en el producto (es una descripción de lo que hace el producto, no una promesa) | packvalidator.online — alcance declarado en /about | 2026-11-19 | — |

Afirmaciones descartadas como Suposición (no se publican esta semana): "Validator te ahorra tiempo de conciliación" (sin estimación de costo publicada), "Validator te ayuda a cumplir la ley" (obligaciones de PyME sin fecha confirmada).

## Week 16 — prueba del proceso de compuerta (hardening)

El prompt de Business Bending de la Semana 16 pide probar el proceso de la Semana 15 dándole una afirmación sin respaldo y viendo si el paso de verificación la detiene. Se usó el mismo "Evidence/claim check" del PACKET (§6): ninguna afirmación se publica sin una fila aquí, y "Suposición" nunca se publica.

**Afirmación de prueba (deliberadamente sin respaldo):** "Operar Validator cuesta $0 por cliente, así que ese es el margen real por cliente." Esta es, palabra por palabra, el error que el propio Brief de MONEY de esta semana nombró como "Fake" — leer un efecto de capas gratuitas como si fuera margen permanente.

**Esperado:** la compuerta la rechaza — no puede tener fila con "Verificado en el producto", "Fuente pública" ni "Observado en 1 empresa (n=1)", porque la evidencia real de esta semana la contradice directamente (Vercel Hobby prohíbe uso comercial desde el cliente #1; Supabase Free se pausa y no tiene respaldos automáticos).

**Resultado real:** rechazada. No se le abrió fila, no se usó en ninguna pieza, y no aparece en PACKET.md ni en /about ni en ningún material público. La compuerta funcionó como está diseñada; no hizo falta corregirla.

**Lo que sí entra al registro, correctamente etiquetado (reemplaza la afirmación falsa):**

| ID | Afirmación (texto exacto) | Etiqueta | Fuente | Fecha | Caduca |
|----|---|---|---|---|---|
| C6 | "El costo real de infraestructura de Validator es $0 hoy, y sube a ~$810 MXN/mes fijos (Vercel Pro + Supabase Pro) en cuanto se le cobra a un cliente" | Fuente pública (límites de los planes) + Observado en 1 empresa (n=1) (que hoy $0 es real para Validator) | vercel.com/docs/limits/fair-use-guidelines, supabase.com/pricing — verificado en la sesión de hardening de MONEY, Semana 16 | 2026-11-29 | 2026-12-29 (reverificar precios de Vercel/Supabase) |

C6 no autoriza decir "$0 para siempre" ni "$0 sin importar cuántos clientes" en ninguna pieza pública — el quiebre en el cliente #1 es parte de la misma fila, no una nota aparte que se pueda omitir.
