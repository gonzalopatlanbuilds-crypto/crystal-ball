# PACKET - Week 15 - Validator (Distribution)

Gonzalo Patlan - Venture: Validator - packvalidator.online
Role this week: OPERATOR. Honors the Shadow Clause via the claims register with publish gate (see §5 of the Brain Bending Brief and CLAIMS_REGISTER.md).

> All packaging photos, chat threads and supplier names in the 3 distribution pieces are invented and labeled "DATOS DE EJEMPLO." The pricing and audience evidence they reference ($3,500/$4,000/$4,500, 45 employees, 4+ suppliers) is real, from Week 13-15 sessions, and stays labeled by evidence state - never averaged or upgraded by a payment, a client wanting exposure, or a partnership.

## 1. Problem in my words

Validator had content and a price, but no distribution and no next step for a stranger. I was also one step from a positioning mistake: treating "~45 employees, 4+ suppliers, has a logistics function" - traits of ONE company - as if it were a validated audience. This week's real problem is testing whether that behavior (reconciling multi-supplier evidence across WhatsApp and Excel) is recognizable to anyone outside that one company, without a team to produce content and without a public page for a stranger to land on besides a Google-login wall built for existing users.

## 2. Exact user

Not a demographic segment. The exact user for this week's test: a stranger who reconciles evidence from 2+ suppliers across spreadsheets and messages today, with or without the Circular Economy Law - recognized by behavior, not by company size.

## 3. Success definition

Before the module closes, all of this is true:

1. 6 content concepts exist across 3 recurring series (Rastro de evidencia, Autodiagnóstico, Transparencia legal), 2 concepts each.
2. 3 finished assets exist across 2+ formats: P1 (image carousel, 3 frames), P2 (PDF), L2 (PDF).
3. `/interes` is live: a public, no-login capture page that logs a real row per submission, insert-only via RLS (no read/update/delete from the client).
4. P1 and P2 (or L2) are ready to send to 2 real strangers through a real channel, each linking to `/interes?pieza=...`. **Honest status: this had not happened by the Week 15 deadline** - see DECISIONS.md. The pieces and the capture flow are built; the actual send is still pending.
5. Every public claim used in the 3 pieces has a row in CLAIMS_REGISTER.md with a label, source, date and expiry; no "Suposición"-labeled claim is published.

## 4. Scope cut (not building this week)

- No paid promotion, no automation framework, no "team of agents" - one person, several separate chats, human approval before publishing (see §process below).
- P3 and L3 stay as sketches/headlines only (they depend on third-party permission I don't have yet: user #3's authorization, or an advisor receiving L3).
- No redesign of /pricing, /about or /simulador - this sprint only adds /interes and the 3 content pieces.
- No claim about time saved or legal compliance anywhere in the 3 pieces - neither has published evidence yet (see CLAIMS_REGISTER.md, discarded as "Suposición").

## 5. Mockups

**3-frame carousel, P1** (`assets/p1_frame1.png`, `p1_frame2.png`, `p1_frame3.png`): today's WhatsApp mess → with Validator, origin + date.

![P1 frame 3](../assets/p1_frame3.png){ width=40% }

**`/interes` capture form** (`assets/w15-mockup-interes.png`): the public next-step the 2 pieces link to.

![Interes mockup](../assets/w15-mockup-interes.png){ width=30% }

## 6. Flow

### Flowchart

```mermaid
flowchart TD
  A["Stranger sees P1 or P2 in a channel"] --> B["Clicks link to /interes?pieza=..."]
  B --> C["Fills contact + optional open answer, no login"]
  C --> D["Insert into interes_distribucion (RLS: insert-only)"]
  D --> E["Gonzalo reads result later via service role, never via client"]
  E --> F["DECISIONS.md: expected vs actual, kept or changed"]
```

![Flowchart](../assets/w15-flowchart.png){ width=70% }

### Swimlane

```mermaid
flowchart LR
  subgraph Stranger
    S1["Sees a piece in a channel"]
    S2["Fills /interes"]
  end
  subgraph System
    Y1["Validates input"]
    Y2["Inserts row, RLS insert-only"]
  end
  subgraph Gonzalo_OPERATOR
    G1["Reads results, service role"]
    G2["Writes honest result in DECISIONS.md"]
  end
  S1 --> S2 --> Y1 --> Y2 --> G1 --> G2
```

![Swimlane](../assets/w15-swimlane.png){ width=70% }

(Shadow clause in this flow: nothing a stranger submits can be edited or deleted from the client, and no claim in a piece can be upgraded by anyone paying or asking nicely - see CLAIMS_REGISTER.md.)

### Creative process (who does each role, since I have no team)

| Role | Who / which chat | Input | Output | Quality check |
|---|---|---|---|---|
| Research | AI with web search, in the claude.ai conversation I opened each source myself from | Question about law status / benchmarks | Findings with sources | I open every cited source before using it |
| Writing | AI, same conversation | Approved findings + brand voice rules | Draft copy for each piece | Checked against the 3 voice rules |
| Visual production | Me, with real screenshots/labeled mockups (not AI image generation - it fails on Spanish text and fakes real packaging) | Draft copy | HTML → PNG/PDF pieces | Visual check against brand palette/layout before sending |
| Evidence/claim check | Claims register, not a chat | Every factual claim in a draft | A labeled row, or a rejection | A claim without a row doesn't publish; "Suposición" never publishes |
| Style review | A fresh chat that only sees the draft + the voice rules, not the building conversation | Finished draft | Style notes | Independent of the building context |
| Approval | Me | Reviewed draft | Go/no-go to send | Final human gate before anything reaches a stranger |

## 7. Benchmark (global to local)

- **Best existing solution on Earth for this is:** ComplyDog (GDPR compliance for SaaS startups) - its first customers came from directly contacting users of an unstable competitor, not from mass content; its free tool got ~90k monthly views but converted poorly.
- **Mine differs or localizes by:** I have no software competitor with a findable user list - my competitor is Excel - so instead of out-SEO-ing anyone, the 3 pieces test recognition directly with 2 strangers through a channel, and the capture flow (`/interes`) replaces ComplyDog's free-tool funnel with a one-field, no-login form sized for someone who has never used software for this.

## 8. Long view (3 years)

If this distribution test holds - a stranger recognizes the provider-evidence moment without needing the law to exist - Validator's growth engine becomes probes, not campaigns: every piece of content exists to test one belief about the audience, logged the same way pricing evidence is logged (by state, never averaged), so three years from now the venture can show exactly which claims about its audience were earned and which are still "first case," not "first audience."
