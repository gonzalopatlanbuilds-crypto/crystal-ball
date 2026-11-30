# PACKET - Week 16 - Validator (Hardening - Make It Survive Contact)

Gonzalo Patlan - Venture: Validator - packvalidator.online
Individual sprint, no Team Bending Blueprint exists yet this week (still pending) - this packet runs on the Brain Bending brief (role: MONEY, `BRIEF_GonzaloPatlan_Week16.pdf`) plus the existing venture history. No new features: three checks, a priority fix, and updated evidence, per the Week 16 instructions.

> Synthetic data only: the `/interes` test submission used in Check 1 is clearly labeled (`PRUEBA Hardening W16`, `prueba-hardening-w16@example.com`) and pending deletion by Gonzalo via the SQL Editor, the same way the Week 15 test row was handled.

## 1. Problem in my words

Validator has run six weeks of features and one week of distribution, but nothing this semester has deliberately tried to break it. This sprint's problem is narrower and more honest: find the most consequential thing that actually breaks under realistic, low-effort conditions (a fast tap, an unsupported claim slipping into a draft, a known-but-unfixed accessibility gap), fix the worst one, and prove the fix with evidence - not add anything new.

## 2. Exact user

Same as Week 15, read through MONEY's lens this week: a stranger who reconciles evidence from 2+ suppliers today and who is the one actually expected to tap "Enviar" on `/interes` from a phone, possibly on a slower connection or a cheaper device - exactly the condition under which the hydration-race failure below actually fires.

## 3. Success definition

Before this sprint closes, all of this is true:

1. Three checks run and recorded: core task in a real browser, a safe-failure case (which doubles as this week's required test of the claims-register process), and an accessibility/realistic constraint.
2. The most consequential reproduced failure is fixed and the fix is re-verified, not just described.
3. The claims-register gate was fed a real unsupported claim and caught it; the correctly-labeled version of that same fact is registered instead (C6 in `docs/CLAIMS_REGISTER.md`).
4. Security floor re-confirmed (no code touched auth/RLS/secrets this week, so this is a re-check, not new work).
5. Evidence updated in place: `DECISIONS.md`, `docs/CLAIMS_REGISTER.md`, this packet, `PERSONA_GonzaloPatlan_Week16.pdf`, `DEMO_SCRIPT_Week16`.
6. Commit/deploy history preserved and extended (this sprint adds its own commits and at least one deploy on top of the existing five-commits/two-deploys baseline).

## 4. Scope cut (not building this week)

- No new feature, screen, or content piece - the Week 16 instructions are explicit: no new features.
- No fix to the known, deferred mobile-scroll gap ("caso 3") - still out of scope, same as every week since Week 13.
- No true signed-out, real-mobile-device run of `/interes` - the biggest honestly-flagged untested risk this week (see DECISIONS.md, Check 1); Gonzalo runs this from his own phone.
- No rebuild of `/about`, `/pricing` or `/simulador` - re-read for the defense deck and shadow clause, not re-built; nothing there was touched or affected by this sprint.
- The two real `/interes` sends to strangers, still pending since Week 15 - this is the actual bottleneck this week's MONEY brief identifies, and it is a distribution task, not a hardening task; it stays the first move for next week.

## 5. Mockups

**Touch-target fix, measured, not assumed** (`assets/w16-mockup-tap-target.png`): the "Ver hallazgos" link before (20px tall, flagged since Week 13 and never fixed) and after (44px tall), both screenshots of the project's own compiled Tailwind CSS under Playwright's iPhone 13 emulation - not a hand-drawn mockup and not AI-generated (AI image generation still fails on real UI/text, as noted since Week 15).

![Tap target before/after](../assets/w16-mockup-tap-target.png){ width=55% }

## 6. Flow

### Hardened `/interes` submission, with actors

```mermaid
flowchart TD
  subgraph Stranger["Desconocido (MONEY: futuro cliente, no solo lead)"]
    S1["Toca 'Enviar' en /interes"]
  end
  subgraph Browser["Navegador - antes de hidratar"]
    B1{"¿React ya conectó onSubmit?"}
    B2["Boton 'Enviar' nace disabled\nhasta que montado=true"]
    B3["Envio nativo GET bloqueado\n(boton disabled tambien frena\nel envio implicito con Enter)"]
  end
  subgraph Client["Navegador - ya hidratado"]
    C1["validarInteres(): campos vacios/invalidos"]
    C2["Error inline, 0 llamadas a Supabase"]
    C3["Insert valido -> interes_distribucion"]
  end
  subgraph DB["Supabase (RLS insert-only)"]
    D1["Fila nueva, created_at/canal fijados por la base"]
  end
  subgraph Gonzalo["Gonzalo (MONEY)"]
    G1["Lee con service role"]
    G2["DECISIONS.md: resultado honesto"]
  end
  S1 --> B1
  B1 -- "No (carrera de hidratacion)" --> B2 --> B3
  B1 -- "Si" --> C1
  C1 -- invalido --> C2
  C1 -- valido --> C3 --> D1 --> G1 --> G2
```

![Flowchart](../assets/w16-flowchart.png){ width=75% }

(Shadow clause in this flow: the mount guard changes nothing about what gets stored or who can read it - `interes_distribucion` stays insert-only for everyone, same as Week 15. It only closes a path where a real stranger's tap produced neither an error nor a saved row.)

### Creative process - this week's test, not a rebuild

No new creative process this week; the existing one (PACKET_W15.md §6) was tested, not changed. See §9 (test plan) for how.

## 7. Benchmark (global to local)

Unchanged from Week 15 (ComplyDog / FirmTracer, see PACKET_W15.md §7) - this week's MONEY brief read the same two cases through cost and distribution, not content: ComplyDog's first customers came from direct outreach, not price or infrastructure, which is the same conclusion this week's break-even work reached independently (the binding constraint is distribution, not cost).

## 8. Architecture and stack

| Layer | Choice | Changed this week? |
|---|---|---|
| App | Next.js (App Router, TypeScript) on Vercel | No |
| Data and auth | Supabase Postgres + Auth with Google | No |
| Access control | RLS on every table, `my_org_id()`, revokes on `public`/`anon` | No - re-confirmed by inspection, not re-tested against the real project (no code change touched it) |
| Evidence store | `evidence_versions`, append-only | No |
| Distribution capture | `interes_distribucion`, insert-only RLS | **Client-side guard added** (`components/FormularioInteres.tsx`): submit button starts `disabled`, enables only after client mount, to remove the pre-hydration native-submit race (see §9) |
| Findings UI | `components/FormularioCarga.tsx` | **Tap target fixed**: "Ver hallazgos" link, 20px -> 44px |
| AI reader + guard | `lib/lector-ia.ts`, `lib/guardia-lector.ts` | No |
| Claims gate | `docs/CLAIMS_REGISTER.md`, human-checked (not code) | **Tested this week** with a deliberately unsupported claim; see §9 |
| Tests | `npm run test:logica`, `npm run test:schema`, `npm run lint` | No new suites; all three still pass clean after both fixes (316/316, 303/303 local, 0 lint errors) |

## 9. Test plan

**Check 1 - core task, real browser (production, via Claude in Chrome):** submitted one clearly-labeled test entry to `/interes?pieza=p1` on `https://www.packvalidator.online` -> ✅ thank-you message, no redirect to login. Honest limits: the browser session was signed in as Gonzalo (not a true anonymous stranger - `/interes` accepts both, so this exercises the accepted path, not the untested one) and the attempted mobile-viewport resize did not actually take effect (known tool limitation since Week 12). Biggest untested risk: a true signed-out, real-phone run - flagged for Gonzalo.

**Check 2 - safe failure case (fixed) + this week's required process test:**
1. Clicking "Enviar" immediately after `/interes` became visible (before hydration) → reproduced twice: native `GET` resubmit, empty query params, **no error shown, no row saved** - a silent dead end. Waiting ~3s before clicking → correct inline error. Root cause: unhydrated `<form onSubmit>`, not a validation-logic bug.
2. **Fix:** submit button `disabled` until a post-mount `montado` flag flips (`useEffect`, the documented exception to "no setState in an effect" - there is no way to derive "has hydration finished" during render). A disabled submit button also blocks the browser's *implicit* Enter-key submission, per the HTML spec, closing both paths with one flag.
3. **Rerun:** clean rebuild, `npm run lint` clean (one inline-documented exception, not a global suppression), `test:logica` 316/316, `test:schema` 303/303. Production re-verification pending this week's deploy (see DECISIONS.md).
4. **Process test (Week 15 creative process, claims register):** fed the gate the exact claim this week's MONEY brief flagged as "Fake" ("operar Validator cuesta $0 por cliente, así que ese es el margen real") → ✅ rejected, no row, never published. The correctly-sourced version of the same fact got its own row (C6, `docs/CLAIMS_REGISTER.md`): $0 today, ~$810 MXN/month fixed once Validator charges anyone (Vercel Hobby's non-commercial restriction + Supabase Pro), sourced to Vercel's and Supabase's own pricing pages.

**Check 3 - accessibility/realistic constraint (fixed):** "Ver hallazgos" tap target, known and unfixed since Week 13 ("mide 20 px de alto... anotado junto con el caso 3"). Measured against the project's own compiled Tailwind CSS under Playwright's iPhone 13 emulation: 20px before, 44px after (`assets/w16-mockup-tap-target.png`). WCAG 2.5.8 AA minimum is 24x24 CSS px; 44px matches common mobile tap-target guidance with margin.

**Security floor (re-checked, no code change required):** `ANTHROPIC_API_KEY` still server-only; every write still goes through a `security definer` RPC; `interes_distribucion` still has no select/update/delete grant for `anon` or `authenticated`; form input still has matching server + database constraints. Nothing here needed Gonzalo's real Supabase project - both suites run local-only or against the public anon key.

**Defense deck and shadow clause:** `/about`'s 10:1 memo and the shared shadow-clause notice are unaffected by this sprint - re-read, not re-built.

## 10. Long view (3 years)

Hardening isn't a one-week event; it's evidence that the venture's discipline (nothing published without a source, nothing shipped without a check) survives contact with real conditions, not just with Gonzalo's own testing. Three years from now, the claims register's "Week 16 - prueba del proceso de compuerta" entry is the kind of record that lets Validator show not just what it claims, but that its own claim-checking process was itself tested against a real failure mode and held - the same append-only, never-silently-upgraded discipline the product sells to its own customers, applied to the venture's own marketing.
