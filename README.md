# BRL Vanguard

[![CI](https://github.com/GitBRL/brlvanguard/actions/workflows/ci.yml/badge.svg)](https://github.com/GitBRL/brlvanguard/actions/workflows/ci.yml)

Multi-role SaaS platform for business maturity diagnostics and consulting. Three portals (Client, Consultant, Admin) guide companies through the Vanguard methodology — from diagnostic assessment to structured action planning.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite |
| UI | shadcn/ui (Radix) + Tailwind CSS |
| State | TanStack React Query, React Context |
| Forms | React Hook Form + Zod |
| Backend | Supabase (Auth, PostgreSQL, Edge Functions) |
| Testing | Vitest + React Testing Library + JSDOM |

## Getting Started

**Prerequisites:** Node.js 20+ and npm

```bash
# Install dependencies
npm install

# Start development server (http://localhost:8080)
npm run dev
```

## Available Scripts

| Script | Description |
|--------|------------|
| `npm run dev` | Vite dev server with HMR |
| `npm run build` | Production build (tsc + Vite) |
| `npm run build:dev` | Development build (skips tsc) |
| `npm run lint` | ESLint |
| `npm run test` | Run all tests |
| `npm run test:watch` | Tests in watch mode |
| `npm run test:coverage` | Tests with V8 coverage report |

## Project Structure

```
src/
├── components/
│   ├── ui/             # shadcn/ui primitives
│   ├── layout/         # ClientLayout, AdminLayout, ConsultorLayout
│   └── ...             # Feature components
├── contexts/           # AuthContext, ClientContext
├── hooks/              # TanStack Query hooks (Supabase data)
├── data/               # Static diagnostic questions & blocks
├── lib/                # Core logic (vanguard-methodology.ts)
├── integrations/       # Supabase client & generated types
├── pages/              # Route pages
└── test/               # Test setup
supabase/
└── functions/          # Edge Functions (user CRUD, calendar, etc.)
```

## Testing & Coverage

```bash
# Run tests
npm run test

# Run with coverage report
npm run test:coverage
```

Coverage is collected via `@vitest/coverage-v8` for business-critical code in `src/lib/`, `src/data/`, `src/hooks/`, and `src/contexts/`. Reports are generated in `coverage/` (text, JSON summary, and LCOV). CI uploads coverage artifacts on every run.

## Architecture

### Roles & Portals

Five roles — `admin`, `director`, `consultant`, `cs`, `client` — with three layout shells routing users to their respective portal. Auth state and role checks live in `AuthContext`.

### Vanguard Methodology Engine

`src/lib/vanguard-methodology.ts` implements the core maturity analysis:

- **5 pillars:** Estrategia, Pessoas, Lideranca, Receita, Processos (+ Marketing, Financeiro)
- **4 maturity stages:** Sobrevivencia → Intuicao → Estruturacao → Escala
- Likert 1–5 scoring with evidence validation (high scores without evidence are downgraded)
- Pareto-based priority index for bottleneck identification

### Data Flow

Components use custom hooks wrapping TanStack React Query calls to Supabase. Diagnostic session progress and answers are persisted server-side; static question definitions live in `src/data/`.
