import { Cartao } from "@/components/core/cliente/ds";
import { ETIQUETAS_DO_WHATSAPP, LINHA_DO_TEMPO, PAINEIS_DO_FLUXO, PROMPT_IA, TEMPERATURAS, texto, type Nomes } from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";
import { BotaoCopiar, CabecalhoDaAba, Eyebrow, Negrito, Posto, Tabela, Td, Th } from "../basicos";

const FUNDO_TEMP: Record<string, string> = {
  quente: "bg-core-danger-soft text-core-danger",
  morno: "bg-core-warning-soft text-core-warning",
  frio: "bg-core-info-soft text-core-info",
};

export function Fluxo90s({ nomes }: { nomes: Nomes }) {
  const prompt = texto(PROMPT_IA, nomes);
  return (
    <div className="space-y-8">
      <CabecalhoDaAba eyebrow="Linha do tempo de cada lead" titulo="A IA abre em segundos, uma pessoa assume a partir de 90 s">
        O relógio começa quando a mensagem chega. A IA responde na hora e prepara a conversa. Depois, a escada garante que, se uma pessoa não respondeu no tempo dela, a próxima assume antes de o cliente esfriar.
      </CabecalhoDaAba>

      <Cartao className="overflow-hidden p-0" aria-label="Linha do tempo">
        <ol className="grid md:grid-cols-5">
          {LINHA_DO_TEMPO.map((s) => (
            <li key={s.t} className="grid content-start gap-1 border-b border-border p-4 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
              <span className={cn("font-mono text-[1.3rem] font-bold leading-none", s.alerta ? "text-core-danger" : "text-core-brand-ink")}>{s.t}</span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{texto(s.quem, nomes)}</span>
              <p className="text-[13px] leading-relaxed">{texto(s.faz, nomes)}</p>
            </li>
          ))}
        </ol>
        <div aria-hidden className="h-1.5 bg-[linear-gradient(90deg,hsl(var(--core-brand))_0%,hsl(var(--core-brand))_60%,hsl(var(--core-warning))_80%,hsl(var(--core-danger))_100%)]" />
      </Cartao>

      <div className="grid gap-3 md:grid-cols-2">
        {PAINEIS_DO_FLUXO.map((p) => (
          <Cartao key={p.posto} className="space-y-2 p-4">
            <Posto>{p.posto}</Posto>
            <h3 className="text-[15px] font-semibold">{p.titulo}</h3>
            <ul className="grid gap-1.5 pl-4 text-[13px] leading-relaxed marker:text-core-brand-ink">
              {p.itens.map((i) => (
                <li key={i} className="list-disc text-muted-foreground"><Negrito texto={texto(i, nomes)} /></li>
              ))}
            </ul>
          </Cartao>
        ))}
      </div>

      <div className="space-y-3">
        <div className="max-w-3xl space-y-1">
          <Eyebrow>Ferramenta</Eyebrow>
          <h3 className="text-lg font-semibold">Etiquetas no WhatsApp</h3>
          <p className="text-[13px] text-muted-foreground">Usar as etiquetas e as filas do próprio WhatsApp multiatendente, sem planilha paralela. Cada conversa carrega sempre três etiquetas: dono, temperatura e etapa.</p>
        </div>
        <Tabela rotulo="Etiquetas no WhatsApp" minWidth={480}>
          <thead>
            <tr>
              <Th>Grupo</Th>
              <Th>Etiquetas</Th>
            </tr>
          </thead>
          <tbody>
            {ETIQUETAS_DO_WHATSAPP.map((e) => (
              <tr key={e.grupo}>
                <Td className="font-semibold">{e.grupo}</Td>
                <Td>
                  {e.grupo === "Temperatura" ? (
                    <span className="flex flex-wrap gap-1.5">
                      {TEMPERATURAS.map((t) => (
                        <span key={t.id} className={cn("rounded-full px-2 py-0.5 text-[11px] font-bold", FUNDO_TEMP[t.id])}>{t.rotulo}</span>
                      ))}
                    </span>
                  ) : texto(e.etiquetas, nomes)}
                </Td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      </div>

      <Cartao className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold">Instruções da IA de atendimento</h3>
            <p className="text-[13px] text-muted-foreground">Substituem as instruções atuais da IA. {nomes.gestor} aprova antes de ativar.</p>
          </div>
          <BotaoCopiar texto={prompt} rotulo="Copiar instruções" />
        </div>
        <pre className="max-h-[340px] overflow-auto whitespace-pre-wrap rounded-xl bg-core-subtle p-4 font-mono text-xs leading-relaxed">{prompt}</pre>
      </Cartao>
    </div>
  );
}
