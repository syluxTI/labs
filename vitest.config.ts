import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// `--coverage` na linha de comando (é como `npm run test:coverage` roda, e é
// o que o CI executa). A instrumentação do v8 custa caro em teste de jsdom:
// medido nesta suíte, `UsuariosTab.evento` sai de 0,8s para 12,3s e o wizard
// de onboarding de 4,8s para ~24s — 5x a 15x. Com o timeout padrão de 5s do
// vitest, esses testes QUEBRAM SEMPRE no CI e passam sempre no
// `npm run test` local, que não instrumenta nada.
const WITH_COVERAGE = process.argv.some((a) => a.startsWith("--coverage"));

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // O CI roda em UTC. Sem fixar o fuso, teste sensível a data passa na
    // máquina do time (-03) e quebra no PR — foi o que aconteceu com a
    // carência da devolutiva. Fixado, `npm run test` local reproduz o CI.
    env: { TZ: "UTC" },
    setupFiles: ["./src/test/setup.ts"],
    // Timeout generoso SÓ na corrida com coverage, pelo motivo medido acima.
    // Sem coverage o padrão de 5s continua valendo, pra que teste pendurado
    // falhe rápido no dia a dia em vez de segurar a suíte por um minuto.
    testTimeout: WITH_COVERAGE ? 60_000 : 5_000,
    hookTimeout: WITH_COVERAGE ? 60_000 : 10_000,
    // Default test run excludes integration/ — those need the local Supabase
    // stack and are run via `npm run test:integration` (own config).
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**", "src/__tests__/integration/**"],
    // A CONCORRÊNCIA DA CORRIDA COM COVERAGE É LIMITADA NO SCRIPT, e não aqui:
    // `test:coverage` roda com `--maxWorkers=50%`. O motivo é medido, não
    // preventivo — com um worker por núcleo mais a instrumentação do v8, o
    // teste do wizard de onboarding (24 perguntas em jsdom) passa fome de CPU e
    // estoura o timeout de 30s DE FORMA INTERMITENTE: na mesma máquina ele
    // levou 6,9s numa execução e mais de 30s na seguinte. Com metade dos
    // workers ele fica em ~18s, e a suíte inteira ainda termina mais rápido
    // (117s contra 153s), porque worker esfomeado não acelera nada.
    //
    // Fica no script, e não em `poolOptions` aqui, para não tornar o
    // `npm run test` do dia a dia mais lento — sem coverage não há o problema.
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "coverage",
      include: [
        "src/lib/**",
        "src/data/**",
        "src/hooks/**",
        "src/contexts/**",
      ],
      exclude: [
        "**/*.{test,spec}.{ts,tsx}",
        "src/components/ui/**",
      ],
    },
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
