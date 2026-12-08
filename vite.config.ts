import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { visualizer } from "rollup-plugin-visualizer";

// PWA do BRL Match: /m e /m/... são servidos pela segunda entrada (m.html),
// com manifesto e service worker próprios — instala só o Match. Em produção
// quem faz isso é a regra `/m/*  /m.html  200` do public/_redirects; aqui é
// o equivalente para `vite dev` / `vite preview`. Arquivos (/m/sw.js,
// /m/manifest.webmanifest, /m/icons/...) seguem servidos do public/.
// Casa só /m e /m/... — /match (o Match web) não é afetado. O arquivo NÃO pode
// se chamar match.html: Vite e Netlify servem /match com match.html quando ele
// existe ("URL limpa") e o PWA tomaria o lugar do Match web.
const MATCH_PWA_ROUTE = /^\/m(\/|$|\?)/;
function matchPwaRoutes(): Plugin {
  const rewrite = (req: { url?: string; headers: { accept?: string } }) => {
    const url = req.url ?? "";
    const path = url.split("?")[0];
    const isFile = /\.[a-z0-9]+$/i.test(path.split("/").pop() ?? "");
    if (MATCH_PWA_ROUTE.test(url) && !isFile && (req.headers.accept ?? "").includes("text/html")) {
      req.url = "/m.html";
    }
  };
  return {
    name: "match-pwa-routes",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        rewrite(req);
        next();
      });
    },
  };
}

// Split heavyweight, infrequently-changing libs into their own long-lived
// chunks so the main app chunk shrinks and stays independently cacheable
// across deploys.
//
// Isto precisa ser FUNÇÃO, não o objeto `{ "recharts": ["recharts"] }`.
// No formato objeto o Rollup joga no chunk a lib listada **e todo o fecho de
// dependências dela** — e aí dependência pequena e compartilhada é sequestrada
// pelo chunk gigante. Era o que acontecia aqui:
//
//   - `clsx` (usado pelo `cn()` em src/lib/utils.ts, ou seja, por toda a app)
//     caía dentro do chunk do recharts → o entry importava 424 KB de recharts
//     de forma ESTÁTICA só pra montar className;
//   - o chunk do recharts por sua vez importava o do flow (d3-* compartilhado);
//   - `base64-js`/`ieee754` (do polyfill de `buffer`) caíam no chunk do pdf →
//     mais 1,5 MB estáticos no entry.
//
// Resultado: `index.html` fazia `modulepreload` de pdf + recharts + flow em
// toda primeira visita (1,02 MB gzip) mesmo sem nenhuma rota usar nada disso.
// Com a função, só os arquivos DA PRÓPRIA lib vão pro chunk nomeado; as
// dependências compartilhadas o Rollup aloca onde são de fato usadas.
const VENDOR_CHUNKS: Array<[string, string[]]> = [
  // Micro-utilitários usados pela app inteira (`cn()`, `cva()`) e também
  // pelas libs grandes. Precisam de chunk próprio e explícito: senão o
  // Rollup os aloca dentro do chunk da lib grande que também os usa, e o
  // entry passa a depender daquele chunk inteiro de forma estática.
  [
    "vendor-utils",
    [
      "clsx",
      "tailwind-merge",
      "class-variance-authority",
      "tslib",
      "buffer",
      "base64-js",
      "ieee754",
    ],
  ],
  // `use-sync-external-store` e `zustand` moram AQUI, e não em vendor-utils,
  // mesmo sendo transitivos (xyflow, radix, supabase) que puxavam o chunk do
  // `flow` pro grafo estático do entry. Em vendor-utils eles criavam um ciclo
  // de chunks que deixava o site em branco:
  //
  //   react-vendor  → vendor-utils  (commonjsHelpers)
  //   vendor-utils  → react-vendor  (o `require("react")` do shim)
  //
  // Com o ciclo, quem entra primeiro é o react-vendor; ele importa
  // vendor-utils, cujo corpo roda ANTES de o react-vendor ter atribuído o
  // binding do React. O shim do use-sync-external-store faz
  // `var useState = React.useState` no topo do módulo → React é `undefined` e
  // o entry inteiro morre com "Cannot read properties of undefined (reading
  // 'useState')", `#root` vazio.
  //
  // No react-vendor não há ciclo (react-vendor já depende de vendor-utils, só
  // num sentido) e não há custo de banda: quem usa esses dois é React, que já
  // é dependência estática do entry.
  [
    "react-vendor",
    [
      "react",
      "react-dom",
      "react-router",
      "react-router-dom",
      "scheduler",
      "use-sync-external-store",
      "zustand",
    ],
  ],
  ["tanstack", ["@tanstack/react-query", "@tanstack/query-core"]],
  ["supabase", ["@supabase/supabase-js"]],
  ["sentry", ["@sentry/react", "@sentry/browser", "@sentry/core"]],
  ["framer", ["framer-motion"]],
  ["pdf", ["@react-pdf/renderer"]],
  ["flow", ["@xyflow/react"]],
  ["leaflet", ["leaflet", "react-leaflet"]],
  ["emoji", ["emoji-picker-react"]],
  ["recharts", ["recharts"]],
];

function manualChunks(id: string): string | undefined {
  const normalized = id.split("\\").join("/");
  // Helper de interop CommonJS que o Rollup injeta como módulo virtual. Quase
  // tudo depende dele, então se ele cair dentro de um chunk de lib (já caiu no
  // do leaflet) o entry passa a importar aquele chunk inteiro.
  if (normalized.includes("commonjsHelpers")) return "vendor-utils";
  if (!normalized.includes("/node_modules/")) return undefined;
  for (const [chunk, packages] of VENDOR_CHUNKS) {
    for (const pkg of packages) {
      if (normalized.includes(`/node_modules/${pkg}/`)) return chunk;
    }
  }
  return undefined;
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  build: {
    // dev: full maps. prod with Sentry token: 'hidden' (maps generated, no
    // sourceMappingURL comment; Sentry uploads + deletes them from dist).
    // prod without Sentry token: no maps at all — keeps source private and
    // strips 20+ MB from each deploy.
    sourcemap:
      mode === "development"
        ? true
        : process.env.SENTRY_AUTH_TOKEN
          ? "hidden"
          : false,
    rollupOptions: {
      // Duas entradas: o app inteiro (index.html) e o PWA do Match (m.html),
      // que só carrega o código do Match.
      input: {
        main: path.resolve(__dirname, "index.html"),
        match: path.resolve(__dirname, "m.html"),
      },
      output: {
        // A forma de OBJETO (`{ "recharts": ["recharts"], ... }`) reapareceu
        // aqui no merge do PWA, duplicando a chave. Em JS a última ganha, então
        // a função seguia valendo — mas o objeto é exatamente o que o
        // comentário do VENDOR_CHUNKS acima adverte contra (foi a causa do
        // "site em branco em prod" do ciclo react-vendor <-> vendor-utils).
        // Reintroduzir é bug silencioso; só a função fica.
        manualChunks: manualChunks,
        // Sem isto o Rollup 4 funde chunk pequeno demais (< 1 KB) no chunk com
        // quem ele mais compartilha dependentes — e foi assim que `clsx`,
        // `tslib` e `base64-js` acabaram DENTRO dos chunks do recharts e do
        // pdf. Como o `cn()` usa clsx em toda a app, o entry passava a
        // importar esses dois chunks gigantes de forma estática. Zero desliga
        // a fusão: utilitário compartilhado vira chunk próprio de 1-2 KB.
        experimentalMinChunkSize: 0,
      },
    },
  },
  // Polyfill Buffer for @react-pdf/renderer (pdfkit) in the browser
  define: {
    "globalThis.Buffer": "globalThis.Buffer",
  },
  optimizeDeps: {
    esbuildOptions: {
      define: {
        global: "globalThis",
      },
    },
  },
  plugins: [
    matchPwaRoutes(),
    react(),
    mode === "development" && componentTagger(),
    sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      sourcemaps: {
        filesToDeleteAfterUpload: ["./dist/**/*.map"],
      },
      disable: !process.env.SENTRY_AUTH_TOKEN,
    }),
    // Generate dist/stats.html with bundle composition (gzip/brotli sizes).
    // Set ANALYZE=1 to also auto-open it after build.
    mode !== "development" &&
      visualizer({
        filename: "dist/stats.html",
        gzipSize: true,
        brotliSize: true,
        open: process.env.ANALYZE === "1",
      }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
