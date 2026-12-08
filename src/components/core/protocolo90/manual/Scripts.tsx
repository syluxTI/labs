import { useState } from "react";
import { Cartao } from "@/components/core/cliente/ds";
import { CATEGORIAS_SCRIPT, SCRIPTS, texto, type CategoriaScript, type Nomes } from "@/lib/core/protocolo90/modelo";
import { BotaoCopiar, CabecalhoDaAba, Chips, Posto } from "../basicos";

export function Scripts({ nomes }: { nomes: Nomes }) {
  const [filtro, setFiltro] = useState<CategoriaScript | "all">("all");
  const lista = SCRIPTS.filter((s) => filtro === "all" || s.c === filtro);
  return (
    <div className="space-y-6">
      <CabecalhoDaAba eyebrow="Biblioteca de mensagens" titulo="Scripts para WhatsApp e telefone">
        Base para personalizar, não para copiar e colar sem ler. Sempre trocar o que está entre colchetes. Mensagens curtas, uma pergunta por vez. Áudio só se o cliente mandar áudio primeiro.
      </CabecalhoDaAba>

      <Chips
        rotulo="Filtrar scripts"
        tamanho="sm"
        opcoes={[{ id: "all" as const, rotulo: "Todos", tom: "neutro" as const }, ...CATEGORIAS_SCRIPT.map((c) => ({ id: c.id, rotulo: c.filtro, tom: "neutro" as const }))]}
        valor={filtro}
        onChange={(v) => setFiltro(v ?? "all")}
      />

      <div className="space-y-3">
        {lista.map((s) => {
          const mensagem = texto(s.m, nomes);
          const categoria = CATEGORIAS_SCRIPT.find((c) => c.id === s.c)?.rotulo ?? s.c;
          return (
            <Cartao key={s.t} as="article" className="overflow-hidden p-0">
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-core-subtle px-4 py-3">
                <h4 className="text-[15px] font-semibold">{s.t}</h4>
                <div className="flex flex-wrap items-center gap-2">
                  <Posto>{categoria}</Posto>
                  <Posto>{texto(s.w, nomes)}</Posto>
                  <BotaoCopiar texto={mensagem} />
                </div>
              </header>
              <div className="space-y-2 p-4">
                <p className="whitespace-pre-wrap rounded-[10px_10px_10px_2px] bg-core-brand-soft px-3.5 py-2.5 text-[14px] leading-relaxed">{mensagem}</p>
                {s.n ? <p className="text-[13px] text-muted-foreground">{texto(s.n, nomes)}</p> : null}
              </div>
            </Cartao>
          );
        })}
      </div>
    </div>
  );
}
