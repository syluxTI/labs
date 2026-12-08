// Fase 0 da migração Supabase -> Railway: esta função está publicada em
// produção (v30, atualizada em 2026-06-04, verify_jwt = false) e nunca esteve no
// repo. O código veio do download de produção sem nenhuma mudança.
// Parece um teste manual (devolve uma página HTML fixa com "oi") e não tem
// chamador no código; mantida aqui só para o repo refletir o que está no ar.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
Deno.serve(()=>new Response("<!DOCTYPE html><html><body><h1>oi</h1></body></html>", {
    headers: {
      "content-type": "text/html; charset=utf-8"
    }
  }));
