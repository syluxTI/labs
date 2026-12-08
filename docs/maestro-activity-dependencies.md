# Maestro — Activity dependency map

> Living map of which Maestro activities depend on which others. Used as a starting point for future work to make these dependencies explicit (UI locks, server-side gates) instead of leaving them as silent runtime 400s.

## TL;DR

- **Hard prereqs in code today: 1.** `vendas-bloco-3-script-vendas` requires `vendas-bloco-3-icp` (explicit `fetchLatestOutputByKey` check in the edge function).
- **Soft prereqs: many.** Most activities call `fetchProfileFromHistory` (in `supabase/functions/_shared/profile.ts`) which scans every prior `activity_submissions.input/output` row for named fields like `empresa`, `produto`, `publico`, `nicho`, `dores`, `ticket_medio`. The activity 400s only at submit time if any required field is still empty.
- **UX surface:** soft prereqs come back from the edge function as `missing_prereqs: [{field, label, placeholder}, …]` in a 400 body. `unwrapEdgeError` (`src/hooks/maestro/useActivitySubmission.ts`) lifts that array onto the error so the activity component can render inline "fill this field" chips.

## Diagram

```mermaid
flowchart LR
  classDef producer fill:#fff3cd,stroke:#bb8800,color:#664d03;
  classDef consumer fill:#e3f2fd,stroke:#1565c0,color:#0d47a1;

  subgraph D1["📅 Day 1 · Onboarding"]
    direction TB
    A1["Prompt Inicial"]:::producer
    A2["Prompt Estruturado"]
  end

  subgraph D2["📅 Day 2 · Branding"]
    direction TB
    B1["Auditoria 10 Dimensões"]
    B2["Iceberg Mapping"]
    B3["Golden Circle"]
    B4["Missão"]
    B5["Visão"]
    B6["Valores"]
    B7["5 Formas de Diferenciação"]
    B8["Posicionamento"]:::producer
    B9["Brand Story"]:::producer
    B10["Personalidade"]
    B11["Tom de Voz"]
    B12["Jornada do Cliente"]
    B13["Touchpoints"]
    B14["Calendário de Conteúdo"]:::consumer
    B15["Perfil Pessoal"]
    B16["ZMOT"]
    B17["Impacto do Branding"]:::consumer
    B18["Brand Book"]
  end

  subgraph D3["📅 Day 3 · Marketing"]
    direction TB
    M1["Diagnóstico Empresário"]
    M2["Atrito na Jornada"]
    M3["Análise SWOT"]
    M4["Canais de Mídia"]:::consumer
    M5["IA em Anúncios"]:::consumer
    M6["Email de Nutrição"]:::consumer
    M7["Isca Digital"]:::consumer
    M8["Oferta Irresistível"]:::consumer
    M9["Stack de Marketing"]:::consumer
    M10["Dashboard de MKT"]:::consumer
  end

  subgraph D4["📅 Day 4 · Vendas"]
    direction TB
    V1["Mapa de Consciência"]
    V2["Organograma Comercial"]
    V3["ICP"]:::producer
    V4["Script de Vendas"]:::consumer
    V5["Eisenhower"]
    V6["Próxima Contratação"]
    V7["Time Comercial"]
    V8["Vendedor Ideal"]
    V9["Mapa de Objeções"]
    V10["SLA Mkt × Vendas"]
    V11["Régua Pós-venda"]
    V12["Playbook Diagnóstico"]
    V13["Régua Relacionamento"]
  end

  subgraph D5["📅 Day 5 · IA"]
    direction TB
    I1["Radar de Gargalos"]
    I2["Blueprint de Automação"]
    I3["Raio-X do Pipeline"]
    I4["Governança de IA"]
    I5["Maturidade em IA"]
  end

  %% ── Hard dependency: explicit prereq check in edge function ──
  V3 ==>|"requer (hard)"| V4

  %% ── Soft profile-field flows: producers fill named fields that consumers later read ──
  B8 -.->|"para / categoria / benefício"| B14
  B8 -.->|"posicionamento"| M4
  B8 -.->|"posicionamento"| M8
  B9 -.->|"origem / problema / transformação"| M6
  B9 -.->|"problema"| M7
  V3 -.->|"icp / segmento / dor"| M5
  V3 -.->|"icp / segmento / dor"| M8

  D1 ~~~ D2
  D2 ~~~ D3
  D3 ~~~ D4
  D4 ~~~ D5
```

**Legend**

- 🟡 **Producer** — fills named profile fields that later activities read.
- 🔵 **Consumer** — reads accumulated profile fields and 400s if they're missing.
- `==>` solid bold = **hard** prereq (explicit `fetchLatestOutputByKey` in code; 400 if upstream activity has no submission).
- `-.->` dashed = **soft** prereq (field-level; consumer is happy if *any* prior submission filled the field, including the user typing it inline).

## Full activity table

> Activity-key is the kebab string used in `maestro.activity_submissions.activity_key`. `Soft fields` lists the profile fields the edge function reads; the activity 400s if any are empty. Edge function paths are under `supabase/functions/`.

### Day 1 — Onboarding

| Activity-key | Display | Hard prereqs | Soft fields |
|---|---|---|---|
| `bloco-1-prompt-inicial` | Prompt Inicial | — | — (output produces `formato` field) |
| `bloco-1-prompt-estruturado` | Prompt Estruturado | — | — |

### Day 2 — Branding

| Activity-key | Display | Hard prereqs | Soft fields |
|---|---|---|---|
| `bloco-2-audit-10-dimensoes` | Auditoria 10 Dimensões | — | — |
| `bloco-2-iceberg-mapping` | Iceberg Mapping | — | — |
| `bloco-3-golden-circle` | Golden Circle | — | — |
| `bloco-3-missao` | Missão | — | — |
| `bloco-3-visao` | Visão | — | — |
| `bloco-3-valores` | Valores | — | — |
| `bloco-4-cinco-formas` | 5 Formas de Diferenciação | — | — |
| `bloco-4-posicionamento` | **Posicionamento** | — | user inputs (produces: `para`, `que_precisa_de`, `categoria`, `beneficio`, `diferente_de`, `porque`) |
| `bloco-5-brand-story` | **Brand Story** | — | user inputs (produces: `origem`, `problema`, `prova`, `transformacao`, `futuro`) |
| `bloco-5-personalidade` | Personalidade | — | — |
| `bloco-5-tom-de-voz` | Tom de Voz | — | — |
| `bloco-6-jornada-cliente` | Jornada do Cliente | — | — |
| `bloco-6-touchpoints` | Touchpoints | — | — |
| `bloco-7-calendario-conteudo` | Calendário de Conteúdo | — | `empresa`, `publico`, `produto`, `ticket_medio`, `nicho`, `dores` |
| `bloco-8-perfil-pessoal` | Perfil Pessoal | — | — |
| `bloco-8-zmot-reveal` | ZMOT | — | — |
| `bloco-9-impacto-branding` | Impacto do Branding | — | `ticket_medio`, `nicho` |
| `bloco-10-brand-book` | Brand Book | — | — |

### Day 3 — Marketing

| Activity-key | Display | Hard prereqs | Soft fields |
|---|---|---|---|
| `mkt-bloco-1-diagnostico-empresario` | Diagnóstico Empresário | — | — |
| `mkt-bloco-2-atrito-jornada` | Atrito na Jornada | — | — |
| `mkt-bloco-3-swot` | Análise SWOT | — | — |
| `mkt-bloco-4-canais-midia` | Canais de Mídia | — | `empresa`, `publico`, `produto`, `nicho`, `dores`, `ticket_medio` |
| `mkt-bloco-4-ia-anuncios` | IA em Anúncios | — | `empresa`, `publico`, `produto`, `nicho`, `dores`, `ticket_medio` |
| `mkt-bloco-5-email-nutricao` | Email de Nutrição | — | `empresa`, `publico`, `produto`, `nicho`, `dores`, `ticket_medio` |
| `mkt-bloco-5-isca-digital` | Isca Digital | — | `empresa`, `publico`, `problema`, `formato` |
| `mkt-bloco-5-oferta-irresistivel` | Oferta Irresistível | — | `empresa`, `publico`, `produto`, `nicho`, `dores`, `ticket_medio`, `dor_principal` |
| `mkt-bloco-5-stack-marketing` | Stack de Marketing | — | `empresa`, `publico`, `produto`, `nicho`, `dores`, `ticket_medio` |
| `mkt-bloco-7-dashboard` | Dashboard de MKT | — | `empresa`, `publico`, `produto`, `nicho`, `dores`, `ticket_medio` |

### Day 4 — Vendas

| Activity-key | Display | Hard prereqs | Soft fields |
|---|---|---|---|
| `vendas-bloco-1-mapa-consciencia` | Mapa de Consciência | — | — |
| `vendas-bloco-1-organograma` | Organograma Comercial | — | — |
| `vendas-bloco-3-icp` | **ICP** | — | user inputs: `segmento`, `dor_principal`, `gatilho`, `decisor`, `faixa_faturamento`, `anti_icp` |
| `vendas-bloco-3-script-vendas` | **Script de Vendas** | `vendas-bloco-3-icp` ⚠️ | `produto`, `icp` (canal comes from form input) |
| `vendas-bloco-5-eisenhower` | Eisenhower | — | — |
| `vendas-bloco-5-proxima-contratacao` | Próxima Contratação | — | — |
| `vendas-bloco-5-time-comercial` | Time Comercial | — | — |
| `vendas-bloco-5-vendedor-ideal` | Vendedor Ideal | — | — |
| `vendas-bloco-6-mapa-objecoes` | Mapa de Objeções | — | — |
| `vendas-bloco-7-sla-mkt-vendas` | SLA Mkt × Vendas | — | — |
| `vendas-bloco-8-regua-pos-venda` | Régua Pós-venda | — | — |
| `vendas-bloco-9-playbook-diagnostico` | Playbook Diagnóstico | — | — |
| `vendas-bloco-10-regua-relacionamento` | Régua Relacionamento | — | — |

### Day 5 — IA

| Activity-key | Display | Hard prereqs | Soft fields |
|---|---|---|---|
| `ia-bloco-2-radar-gargalos` | Radar de Gargalos | — | — |
| `ia-bloco-3-blueprint-automacao` | Blueprint de Automação | — | — |
| `ia-bloco-5-raio-x-pipeline` | Raio-X do Pipeline | — | — |
| `ia-bloco-7-governanca-ia` | Governança de IA | — | — |
| `ia-bloco-7-maturidade-ia` | Maturidade em IA | — | — |

## How the dependency mechanism works

### Hard prereqs — `fetchLatestOutputByKey`

Defined in `supabase/functions/_shared/profile.ts`. Signature:

```ts
fetchLatestOutputByKey(client, userId, activityKey) → Record | null
```

Returns the latest submission's `output` for that activity, or `null` if the user never did it. Edge functions check the result and 400 with a "primeiro" / "obrigatório" message if it's null.

Today this is used in **exactly one** place:

```ts
// supabase/functions/maestro-activity-vendas-script/index.ts
let icp = rf(body?.icp);
if (!icp) {
  const icpOutput = await fetchLatestOutputByKey(userClient, user.id, 'vendas-bloco-3-icp');
  icp = normalizeIcpOutput(icpOutput);
}
if (!fields.icp) return json({ error: 'icp obrigatorio (gere a atividade de ICP primeiro)' }, 400);
```

### Soft prereqs — `fetchProfileFromHistory`

Defined in the same shared file. Signature:

```ts
fetchProfileFromHistory(client, userId) → Record<string, string>
```

Walks the user's last 100 submissions (newest first) and pulls the first non-empty value for each field listed in `PROFILE_KEY_MAPPINGS`. Each key maps to a list of synonyms found across activity inputs/outputs:

```ts
PROFILE_KEY_MAPPINGS = {
  empresa: ['empresa', 'nome_empresa', 'brand_name'],
  publico: ['publico', 'publico_descrito', 'perfil_atual', 'para_quem'],
  produto: ['produto', 'produto_principal', 'produto_servico'],
  ticket_medio: ['ticket_medio'],
  nicho: ['nicho'],
  dores: ['dores', 'dor_principal'],
  // …
};
```

So `produto` could be filled by **any** activity whose input or output has a `produto`, `produto_principal`, or `produto_servico` key. This is why the dashed edges in the diagram converge from many possible sources.

### Frontend surface — `missing_prereqs`

When an edge function returns `400 { error, missing_prereqs: [{field, label, placeholder}] }`, `unwrapEdgeError` (`src/hooks/maestro/useActivitySubmission.ts`) lifts the array onto the thrown `ActivitySubmissionError`. The activity component reads `error.missingPrereqs` and renders inline chips so the student fills the field without leaving the activity. See `OfertaIrresistivelActivity`, `IscaDigitalActivity`, `BrandingAudit10DActivity` for examples.

## When to make a soft dep hard

Heuristic: if the activity is **meaningless without** a specific upstream activity (not just a field), promote it to a hard dep.

Example: Script de Vendas without ICP is meaningless → already hard.
Counter-example: Calendário de Conteúdo needs `produto`/`empresa` but the student can type those during onboarding or any branding activity → soft is correct.

## Future work — making the tree enforceable

Two complementary directions:

1. **Per-activity locks (visible to students).** Add a `prereqs: string[]` registry per `activity_key` on the frontend, then `Dashboard.tsx` / `BlockContent.tsx` render a 🔒 on locked activities and route the student to the prereq before letting them open the locked one. Cheaper to ship; doesn't require edge-function changes.
2. **Server-side linear gate.** Extend more edge functions to call `fetchLatestOutputByKey` and 400 with structured `missing_prereqs` pointing at the upstream activity. Closes the back door of "POST directly to the edge function". The Script de Vendas → ICP edge already follows this pattern.

A reasonable v1 might add hard edges for the cases where the dashed soft chain is most error-prone, e.g.:

- `bloco-7-calendario-conteudo` ← any of `bloco-4-posicionamento`, branding/marketing trio
- `mkt-bloco-5-oferta-irresistivel` ← `vendas-bloco-3-icp`
- `mkt-bloco-5-isca-digital` ← `bloco-5-brand-story`

…but this depends on the curriculum intent (do students *need* to do branding before marketing?). The diagram shows what the code currently allows, not what the program designer assumes.

## Source files referenced

- `supabase/functions/_shared/profile.ts` — `fetchLatestOutputByKey`, `fetchProfileFromHistory`, `PROFILE_KEY_MAPPINGS`
- `supabase/functions/maestro-activity-vendas-script/index.ts` — only hard-prereq site today
- `src/hooks/maestro/useActivitySubmission.ts` — error unwrapper that lifts `missing_prereqs`
- Activity edge functions: `supabase/functions/maestro-activity-*` (~50 directories)
- Activity components: `src/components/maestro/activities/*.tsx` (~50 files)
