// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v32, atualizada em 2026-06-04, verify_jwt = false) e nunca esteve no
// repo. O código veio do download de produção sem nenhuma mudança.
// Página pública "Calculadora de Precificação para Clínicas Médicas"
// (html.ts) e, com ?file=xlsx, a planilha correspondente (x.ts, xlsx em
// base64). Não tem chamador no código; se é usada, é por link externo.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { HTML } from "./html.ts";
import { X } from "./x.ts";
const CORS = {
  "access-control-allow-origin": "*"
};
const DISP = String.fromCharCode(39) + "attachment; filename=Precificacao-Clinica-Medica.xlsx" + String.fromCharCode(39);
Deno.serve((req)=>{
  const url = new URL(req.url);
  if (url.searchParams.get("file") === "xlsx") {
    try {
      const bytes = Uint8Array.from(atob(X), (c)=>c.charCodeAt(0));
      return new Response(bytes, {
        headers: {
          ...CORS,
          "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "content-disposition": DISP
        }
      });
    } catch (_e) {
      return new Response("Excel indisponivel", {
        status: 503,
        headers: CORS
      });
    }
  }
  return new Response(HTML, {
    headers: {
      ...CORS,
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300"
    }
  });
});
