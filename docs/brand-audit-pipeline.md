# Brand Audit AI — Complete Pipeline Documentation

> Single source of truth for the Brand Audit diagnostic and AI report system.
> Last updated: 2026-02-26

---

## 1. Overview

The Brand Audit is a **brand health diagnostic wizard** that evaluates brands across **125 indicators**, **25 criteria**, and **6 weighted dimensions**. After the assessment, Claude Sonnet 4.6 generates a strategic AI report with:

- 6 specialist persona analyses (one per dimension)
- Optional logo visual analysis via Claude Vision API
- Three-tier action plan (immediate / short-term / medium-term)
- Urgency ranking, implementation timeline, and strategic conclusion
- Classification outcome: **Rebranding**, **Brand Update**, or **OK**

---

## 2. End-to-End Flow

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. WIZARD: CONTEXT COLLECTION                                   │
│    intro → brand_access (logo upload) → segment → product       │
└───────────────────────────┬─────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ 2. WIZARD: QUESTIONNAIRE                                        │
│    125 indicators (0/1/2) across 25 criteria, 6 dimensions      │
│    Live scoring per criterion and dimension                     │
└───────────────────────────┬─────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ 3. CLIENT-SIDE SCORING                                          │
│    computeOverallScore() → overall (1–10), classification,      │
│    dimension results — saved to brand_audit_sessions             │
└───────────────────────────┬─────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ 4. LOGO UPLOAD (optional)                                       │
│    Upload to Supabase Storage: diagnostic-materials bucket       │
│    Path: brand-audit/{session_id}/logo.{ext}                    │
└───────────────────────────┬─────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ 5. EDGE FUNCTION: generate-brand-audit-report                   │
│    Fetch session + company data                                 │
│    Download logo → base64 for Vision API                        │
│    Build prompt with all indicator-level answers                 │
│    Claude Sonnet 4.6 · 16,000 max tokens · Vision (if logo)    │
└───────────────────────────┬─────────────────────────────────────┘
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│ 6. STORE & RENDER                                               │
│    brand_audit_sessions.ai_insights = { version, report }       │
│    BrandAuditReport: on-screen with tabs and specialist cards   │
│    BrandAuditPdf: multi-page 16:9 PDF with charts              │
└─────────────────────────────────────────────────────────────────┘
```

---

## 3. File Map

| File | Lines | Purpose |
|------|------:|---------|
| `src/types/brand-audit.ts` | 244 | All TypeScript types and interfaces |
| `src/lib/brand-audit-scoring.ts` | 125 | Scoring algorithms + classification constants |
| `src/data/brand-audit-data.ts` | 411 | 6 dimensions, 25 criteria, 125 indicators |
| `src/pages/BrandAudit.tsx` | 229 | Page: wizard orchestration + state management |
| `src/components/brand-audit/BrandAuditIntro.tsx` | 151 | Welcome screen with overview |
| `src/components/brand-audit/BrandAuditContext.tsx` | 336 | Logo upload + segment + product collection |
| `src/components/brand-audit/BrandAuditAssessment.tsx` | 319 | Progressive questionnaire with live scoring |
| `src/components/brand-audit/BrandAuditGenerating.tsx` | 114 | Animated loading state |
| `src/components/brand-audit/BrandAuditReport.tsx` | 701 | Full AI report display |
| `src/components/brand-audit/BrandAuditPdf.tsx` | 646 | PDF generation (@react-pdf/renderer) |
| `src/hooks/useBrandAudit.ts` | 144 | React Query hooks (save, generate, poll) |
| `supabase/functions/generate-brand-audit-report/index.ts` | 757 | Edge function: Claude API integration |
| **Total** | **~4,177** | |

---

## 4. Scoring Methodology

**File:** `src/lib/brand-audit-scoring.ts` (125 lines) + `src/data/brand-audit-data.ts` (411 lines)

### Indicator Scoring

Each of the 125 indicators is scored on a 3-point scale:

| Score | Label | Meaning |
|:-----:|-------|---------|
| 0 | Inexistente | Not present |
| 1 | Parcial | Partially implemented |
| 2 | Consistente | Fully consistent |

### Criterion Score

Each criterion has 5 indicators. The criterion score is:
```
criterionScore = MAX(1, sum of 5 indicator scores)
```
Maximum possible: 10, minimum: 1.

### 6 Weighted Dimensions

| # | Dimension | Weight | Criteria Count |
|:-:|-----------|:------:|:-:|
| 1 | Core Strategy | 25% | 6 (Propósito, Missão/Visão, Valores, Público-alvo, Posicionamento, Proposta de Valor) |
| 2 | Storytelling | 15% | 4 (História, Pilares de Mensagem, Personalidade, Slogan/Pitch) |
| 3 | Identidade Verbal | 15% | 4 (Tom de Voz, Regras de Linguagem, Naming, Consistência Omnicanal) |
| 4 | Experiência | 20% | 4 (Princípios de CX, Jornada/Touchpoints, Atendimento, Cultura Interna) |
| 5 | Identidade Visual | 15% | 4 (Sistema Visual, Layout/Grid, Imagética/Assets, Acessibilidade) |
| 6 | Aplicações & Governança | 10% | 3 (Aplicações-chave, Templates/Assets, Governança) |

Dimension score = weighted average of criteria scores (rounded to 0.1).

### Overall Score & Classification

Overall score = grand average across dimensions (1–10 scale).

| Score Range | Classification | Color |
|:-----------:|----------------|-------|
| ≤ 3 | REBRANDING | #E74C3C (red) |
| 3.1–6 | BRAND_UPDATE | #FFCD01 (yellow) |
| > 6 | OK | #8BBF4A (green) |

---

## 5. Wizard Steps

**File:** `src/pages/BrandAudit.tsx` (229 lines)

```
intro → brand_access → segment → product → questionnaire → generating → report
```

| Step | Component | Description |
|------|-----------|-------------|
| `intro` | `BrandAuditIntro` | Overview, 4-step "how it works", 6 dimensions preview, scoring explanation |
| `brand_access` | `BrandAuditContext` | Logo upload (drag-drop, PNG/JPG/WebP, max 5 MB) + logo preview |
| `segment` | `BrandAuditContext` | Segment input with 12 preset suggestions |
| `product` | `BrandAuditContext` | Main product/service textarea |
| `questionnaire` | `BrandAuditAssessment` | 125 indicators, one criterion at a time, live scoring, dimension sidebar |
| `generating` | `BrandAuditGenerating` | Animated orb with rotating status messages, ~15–30s estimate |
| `report` | `BrandAuditReport` | Full AI report with tabs, charts, PDF download |

### State Management

- `step` — Current wizard step
- `logoFile`, `segment`, `mainProduct` — Context info
- `answers` — `IndicatorAnswers` (Record mapping indicator IDs to 0/1/2)
- `sessionId` — Tracks saved session in DB

### Hooks

| Hook | Purpose |
|------|---------|
| `useSaveBrandAudit()` | Insert session to `brand_audit_sessions` |
| `useGenerateBrandAuditAi()` | Call edge function |
| `useBrandAuditSession(id)` | Poll for AI completion (3s interval, 2-min timeout) |
| `useLatestBrandAudit()` | Fetch most recent session for company |

---

## 6. Edge Function (generate-brand-audit-report)

**File:** `supabase/functions/generate-brand-audit-report/index.ts` (757 lines)

### Auth & Authorization

- Requires `Authorization` header (JWT from Supabase auth)
- Verifies user ownership of session (for client role)
- Uses service role for cross-table access

### Data Pipeline

1. Parse request: `{ brand_audit_session_id }`
2. Fetch session + company data (admin client)
3. Download logo from `diagnostic-materials` bucket (if available)
4. Convert logo to base64, detect MIME type (PNG/JPEG/WebP)
5. Mark session as `"generating"`
6. Build user prompt from all answers (per dimension, top 5 weak/strong criteria)
7. Call Claude API with user content (text + optional image)
8. Parse JSON from response
9. Store `ai_insights` with version, generated_at, model, report
10. Update session status to `"completed"` or `"failed"`

### Claude API Configuration

| Setting | Value |
|---------|-------|
| Model | `claude-sonnet-4-6-20250514` |
| Max Tokens | 16,000 |
| Vision | Enabled (when logo provided) |
| Output format | JSON (BrandAuditAiReport) |

### System Prompt Structure (~470 lines)

1. **Role:** "Consultor estratégico de branding"
2. **Framework de Decisão:** Three classification outcomes with decision logic
3. **6 Specialist Personas:**

| Dimension | Persona |
|-----------|---------|
| d1 — Core Strategy | Estrategista de Marca |
| d2 — Storytelling | Especialista em Narrativa de Marca |
| d3 — Identidade Verbal | Linguista de Marca |
| d4 — Experiência | Especialista em Customer Experience |
| d5 — Identidade Visual | Diretor de Arte & Design Estratégico |
| d6 — Governança | Gestor de Marca & Brand Operations |

4. **Per-dimension rules:** Min 5 recommendations (high → medium → low), analysis in specialist voice, indicator references required
5. **Logo analysis criteria (9)** — when image provided
6. **Urgency ranking formula** — Criteria ordered by need (critical ≤3, high 4–5, medium 6–7)
7. **Implementation timeline** — 5 phases, 9-month horizon
8. **Strategic conclusion** — 3 directives with measurable outcomes

### Storage

```json
{
  "version": 1,
  "generated_at": "2026-02-26T...",
  "model": "claude-sonnet-4-6-20250514",
  "report": { /* BrandAuditAiReport */ }
}
```

---

## 7. BrandAuditAiReport Structure

**File:** `src/types/brand-audit.ts` (244 lines)

| Section | Type | Key Fields |
|---------|------|------------|
| Executive Summary | `AiExecutiveSummary` | overall_assessment, key_findings[], classification_rationale |
| Dimensions (×6) | `AiDimensionAnalysis` | dimension_id, dimension_name, specialist_title, score, classification, analysis, strengths[], weaknesses[], recommendations[] |
| Cross-Dimension Insights | `AiCrossDimensionInsight[]` | title, dimensions_involved[], description, risk_level (high/medium/low) |
| Action Plan | `AiActionPlan` | immediate[], short_term[], medium_term[] — each `AiActionItem` has dimension, criterion, effort, timeline |
| Quick Wins | `AiQuickWin[]` | title, indicator_ref, current_score, description |
| Urgency Ranking | `AiUrgencyRanking` | title, description, items[] (criterion, score, justificativa, solucao, key_terms[]), strategic_insight |
| Implementation Timeline | `AiImplementationTimeline` | title, description, total_duration, phases[] (5 phases: Fundação → Estruturação → Ativação → Consolidação → Escala) |
| Strategic Conclusion | `AiStrategicConclusion` | title, description, directives[], expected_result, final_recommendation, key_terms[] |
| Logo Analysis (optional) | `AiLogoAnalysis` | overall_assessment, criteria[] (9), positioning_coherence |

### Recommendation Priority

Each `AiRecommendation` has: title, description, priority (`high` | `medium` | `low`), impact.

### Logo Analysis Criteria (9)

| Criterion | Rating Scale |
|-----------|-------------|
| Tipografia | strong / adequate / weak |
| Teoria de Cores | strong / adequate / weak |
| Escalabilidade | strong / adequate / weak |
| Composição | strong / adequate / weak |
| Contraste | strong / adequate / weak |
| Alinhamento | strong / adequate / weak |
| Originalidade | strong / adequate / weak |
| Versatilidade | strong / adequate / weak |
| Coerência com Posicionamento | strong / adequate / weak |

---

## 8. System Prompt Summary

The system prompt instructs Claude as a strategic branding consultant. Key elements:

### Framework de Decisão
- **REBRANDING** (score ≤ 3): Fundamental rebuild needed
- **BRAND_UPDATE** (3.1–6): Partial restructuring
- **OK** (> 6): Maintain & optimize

### Scoring System
- Reference specific indicator IDs (e.g., `d1-c1-i3`) in analysis
- Use only provided data — never invent

### Dimension Weights & Personas
Each dimension analyzed by its specialist persona. Output must include specialist_title, min 5 recommendations per dimension, strengths/weaknesses with indicator references.

### Urgency Ranking Formula
Criteria ranked by urgency level:
- **Critical:** score ≤ 3
- **High:** score 4–5
- **Medium:** score 6–7

### Timeline Phases
5 phases over 9 months:
1. Fundação (M0–M1)
2. Estruturação (M2–M3)
3. Ativação (M4–M5)
4. Consolidação (M6–M7)
5. Escala (M8–M9)

### Conclusion Requirements
3 strategic directives with measurable expected outcomes.

---

## 9. BrandAuditReport (On-Screen)

**File:** `src/components/brand-audit/BrandAuditReport.tsx` (701 lines)

### Sections Rendered

1. **Overall Score Hero** — Large score display (1–10), classification badge, executive summary, key findings
2. **Dimension Overview Chart** — Recharts horizontal bar chart (1–10 scale) with reference lines at 3 and 7
3. **Logo Analysis** (if provided) — 9-criteria grid with strong/adequate/weak ratings
4. **Dimension Deep-Dives** (×6) — Specialist title, score, strengths/weaknesses, recommendations with priority badges and hoverable key terms
5. **Cross-Dimension Insights** — Multi-dimensional patterns with risk levels
6. **Action Plan** — Three tiers: immediate, short-term, medium-term
7. **Quick Wins** — High-impact, low-effort wins
8. **Urgency Ranking** — Ranked criteria with risk levels, solutions, key terms
9. **Implementation Timeline** — 5 phases with deliverables
10. **Strategic Conclusion** — Directives and final recommendation

### Color Schemes

| Category | Tokens |
|----------|--------|
| Priority | high (red), medium (amber), low (green) |
| Risk | high (red), medium (amber), low (green) |
| Urgency | critical (red), high (orange), medium (amber) |
| Phase | #E74C3C → #FFCD01 → #3B82F6 → #8B5CF6 → #8BBF4A |

### UI Features
- Hover cards for key term definitions
- External links for resources
- Framer Motion animations
- Responsive grid layouts
- PDF download button

---

## 10. BrandAuditPdf

**File:** `src/components/brand-audit/BrandAuditPdf.tsx` (646 lines)

### Layout
- **Library:** @react-pdf/renderer
- **Aspect ratio:** 16:9 (960×540 px)
- **Structure:** Bordeaux sidebar (180px) + content area (780px)
- **Font:** Sora (400, 600, 700 weights)

### Brand Colors

| Token | Hex | Usage |
|-------|-----|-------|
| `BORDEAUX` | #93000E | Primary sidebar |
| `BORDEAUX_LIGHT` | #b8001a | Sidebar accent |
| `TEXT_DARK` | #1a1a1a | Main text |
| `TEXT_MED` | #555555 | Body text |
| `TEXT_LIGHT` | #999999 | Tertiary text |
| `LIGHT_BG` | #fafafa | Page background |
| `CARD_BG` | #ffffff | Card background |
| `BORDER` | #e8e8e8 | Dividers |

### Pages

| Page | Content |
|------|---------|
| Title | Vanguard logo, report title, company name |
| Overview | Overall score (1–10), classification, legend |
| Dimension Bars | SVG horizontal bars for 6 dimensions |
| Logo Analysis | 9-criteria grid (if logo provided) |
| Dimension Detail (×6) | Score, classification, criteria bars, strengths/weaknesses |
| Cross-Dimension Insights | Multi-dimensional patterns |
| Quick Wins | High-impact actions |
| Urgency Ranking | Priority bars (SVG RankingBars) |
| Cronograma | Timeline phases (SVG GanttChart) |
| Conclusão | Strategic directives + final recommendation |

### SVG Chart Types

| Chart | Description |
|-------|-------------|
| `DimensionBarsChart` | Horizontal bars for 6 dimensions, color-coded by classification |
| `CriteriaBarsChart` | Vertical bars for criteria within a dimension |
| `RankingBars` | Priority ranking with colored horizontal bars |
| `GanttChart` | Timeline phases across 9-month horizon |

---

## 11. Database Schema

### Table: `brand_audit_sessions`

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID (PK) | Auto-generated |
| `company_id` | UUID (FK → companies) | Company reference |
| `user_id` | UUID (FK → auth.users) | Session creator |
| `website_url` | TEXT | Company website |
| `logo_storage_path` | TEXT | Path in `diagnostic-materials` bucket |
| `segment` | TEXT | Business segment |
| `main_product` | TEXT | Main product/service description |
| `answers` | JSONB | `IndicatorAnswers` — indicator ID → score (0/1/2) |
| `overall_score` | NUMERIC | Computed overall score (1–10) |
| `overall_classification` | TEXT | "REBRANDING" / "BRAND_UPDATE" / "OK" |
| `dimension_results` | JSONB | `DimensionResult[]` |
| `ai_insights` | JSONB | `BrandAuditAiInsights` (version, model, report) |
| `ai_status` | TEXT | "pending" / "generating" / "completed" / "failed" |
| `ai_error` | TEXT | Error message (if failed) |
| `created_at` | TIMESTAMP | Auto-generated |
| `updated_at` | TIMESTAMP | Auto-updated |

### Indexes
- `company_id` + `created_at` (for latest-session query)
- `user_id` (for ownership verification)

### Storage
- Bucket: `diagnostic-materials`
- Logo path: `brand-audit/{session_id}/logo.{ext}`
- Formats: PNG, JPG, WebP — max 5 MB

---

## 12. Key Design Decisions

1. **6 Specialist Personas** — Each dimension gets analysis from a domain expert voice (e.g., "Estrategista de Marca" for Core Strategy). This produces richer, more contextual recommendations than a single generic analysis.

2. **Optional Logo via Vision API** — Logo analysis is additive, not required. When provided, Claude Vision evaluates 9 visual design criteria. The report gracefully omits logo sections when no image is uploaded.

3. **Weighted Dimensions** — Core Strategy (25%) and Experiência (20%) carry the most weight, reflecting that strategic foundation and customer experience have the highest business impact. Governance (10%) is lowest as it's an operational enabler.

4. **Three-Tier Action Plan** — Actions are bucketed by urgency (immediate / short-term / medium-term) with effort estimates, making the report immediately actionable rather than just diagnostic.

5. **Threshold-Based Classification** — The ≤3 / 3.1–6 / >6 thresholds create clear, defensible recommendations. "Rebranding" is reserved for truly critical cases, while "Brand Update" covers the common middle ground.

6. **125 Binary-Plus Indicators** — Using 0/1/2 scoring (Inexistente/Parcial/Consistente) reduces subjectivity compared to broader Likert scales. Five indicators per criterion ensure thorough coverage without decision fatigue.

7. **Client-Side Scoring** — Scores are computed in the browser (`computeOverallScore()`) before saving, providing instant feedback during the questionnaire. The edge function reads stored scores rather than recalculating.

8. **Polling Strategy** — The frontend polls every 3 seconds with a 2-minute timeout, balancing responsiveness against unnecessary API calls. Terminal states (`completed`, `failed`) stop polling immediately.
