import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, CalendarX, Check, ExternalLink, MapPin, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonCards } from "@/components/shared/Skeletons";
import {
  useMatchEventos,
  useResponderEvento,
  type EventoComResposta,
} from "@/hooks/match/useMatchEvents";
import { EmptyState, ScreenHeader } from "../components/ui";
import {
  acontecendoAgora,
  linkDoMapa,
  quandoEvento,
  respostaAberta,
  seloDaData,
  separarEventos,
  type RespostaEvento,
} from "../lib/eventos";

// Aba Eventos (PWA /m/eventos e web /match/eventos): os eventos que a BRL
// cadastra no admin do Match. Cada pessoa confirma ou recusa presença até o
// evento começar; depois a resposta fica só para consulta.

/** Descrições maiores que isso começam recolhidas, com "Ver mais". */
const DESCRICAO_CURTA = 180;

function SeloDaData({ iso, apagado }: { iso: string; apagado?: boolean }) {
  const { dia, mes, semana } = seloDaData(iso);
  return (
    <div
      aria-hidden
      className={cn(
        "flex h-[68px] w-[60px] shrink-0 flex-col items-center justify-center rounded-2xl",
        apagado ? "bg-[#f1f2f4] text-[var(--match-grey-medium)]" : "bg-[var(--match-accent-soft)] text-[var(--match-navy)]",
      )}
    >
      <span className="text-[11px] font-semibold uppercase leading-none">{semana}</span>
      <span className="mt-1 text-[24px] font-bold leading-none">{dia}</span>
      <span className="mt-1 text-[11px] font-semibold uppercase leading-none">{mes}</span>
    </div>
  );
}

function Descricao({ texto }: { texto: string }) {
  const [aberta, setAberta] = useState(false);
  const longa = texto.length > DESCRICAO_CURTA;
  return (
    <div className="mt-2 text-[14px] leading-snug text-[var(--match-grey-shadow)]">
      <p className={cn("whitespace-pre-line", longa && !aberta && "line-clamp-3")}>{texto}</p>
      {longa ? (
        <button
          type="button"
          onClick={() => setAberta((v) => !v)}
          className="mt-1 text-[13px] font-semibold text-[var(--match-navy)]"
        >
          {aberta ? "Ver menos" : "Ver mais"}
        </button>
      ) : null}
    </div>
  );
}

/** O que fica no lugar dos botões depois que o evento começa. */
const RESPOSTA_FECHADA: Record<RespostaEvento | "nenhuma", string> = {
  confirmado: "Você confirmou presença",
  recusado: "Você recusou este evento",
  nenhuma: "Você não respondeu",
};

function BotoesDeResposta({
  evento,
  enviando,
  onResponder,
}: {
  evento: EventoComResposta;
  enviando: boolean;
  onResponder: (status: RespostaEvento) => void;
}) {
  const atual = evento.minha_resposta;
  const base =
    "flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-[14px] font-semibold transition-colors disabled:opacity-60";
  return (
    <div role="group" aria-label={`Sua resposta para ${evento.title}`} className="mt-3 flex gap-2">
      <button
        type="button"
        aria-pressed={atual === "confirmado"}
        disabled={enviando}
        onClick={() => atual !== "confirmado" && onResponder("confirmado")}
        className={cn(
          base,
          atual === "confirmado"
            ? "bg-[var(--match-navy)] text-white"
            : "border border-[var(--match-navy)] bg-white text-[var(--match-navy)] active:bg-[var(--match-accent-soft)]",
        )}
      >
        <Check className="h-4 w-4" strokeWidth={2.6} />
        {atual === "confirmado" ? "Confirmado" : "Confirmar"}
      </button>
      <button
        type="button"
        aria-pressed={atual === "recusado"}
        disabled={enviando}
        onClick={() => atual !== "recusado" && onResponder("recusado")}
        className={cn(
          base,
          atual === "recusado"
            ? "bg-[#5f6670] text-white"
            : "border border-[var(--match-border)] bg-white text-[var(--match-grey-shadow)] active:bg-black/5",
        )}
      >
        <X className="h-4 w-4" strokeWidth={2.6} />
        {atual === "recusado" ? "Recusado" : "Recusar"}
      </button>
    </div>
  );
}

function CartaoDoEvento({
  evento,
  agora,
  enviando,
  onResponder,
}: {
  evento: EventoComResposta;
  agora: Date;
  enviando: boolean;
  onResponder: (status: RespostaEvento) => void;
}) {
  const aberto = respostaAberta(evento, agora);
  const agoraMesmo = acontecendoAgora(evento, agora);
  const encerrado = !aberto && !agoraMesmo;
  const mapa = linkDoMapa(evento);

  return (
    <li
      className={cn(
        "rounded-[20px] border border-[var(--match-border)] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
        encerrado && "bg-[#fafafb]",
      )}
    >
      <article aria-label={evento.title}>
        <div className="flex gap-3">
          <SeloDaData iso={evento.starts_at} apagado={encerrado} />
          <div className="min-w-0 flex-1">
            {agoraMesmo ? (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-[#e5304a]/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#e5304a]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#e5304a]" />
                Acontecendo agora
              </span>
            ) : null}
            <h3
              className={cn(
                "text-[16px] font-bold leading-snug",
                encerrado ? "text-[var(--match-grey-medium)]" : "text-[var(--match-grey-shadow)]",
              )}
            >
              {evento.title}
            </h3>
            <p className="mt-0.5 text-[13px] text-[var(--match-grey-medium)]">{quandoEvento(evento, agora)}</p>
            <p className="mt-1 flex items-start gap-1 text-[13px] text-[var(--match-grey-shadow)]">
              <MapPin className="mt-[1px] h-3.5 w-3.5 shrink-0 text-[var(--match-grey-medium)]" />
              <span className="min-w-0">
                <span className="font-medium">{evento.location}</span>
                {evento.address ? <span className="text-[var(--match-grey-medium)]"> · {evento.address}</span> : null}
              </span>
            </p>
            {mapa && !encerrado ? (
              <a
                href={mapa}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--match-navy)]"
              >
                Ver no mapa <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
          </div>
        </div>

        {evento.description?.trim() && !encerrado ? <Descricao texto={evento.description.trim()} /> : null}

        {aberto ? (
          <BotoesDeResposta evento={evento} enviando={enviando} onResponder={onResponder} />
        ) : (
          <p
            className={cn(
              "mt-3 text-[13px] font-semibold",
              evento.minha_resposta === "confirmado" ? "text-[var(--match-navy)]" : "text-[var(--match-grey-medium)]",
            )}
          >
            {RESPOSTA_FECHADA[evento.minha_resposta ?? "nenhuma"]}
          </p>
        )}
      </article>
    </li>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">
        {titulo}
      </h2>
      <ul className="space-y-3">{children}</ul>
    </section>
  );
}

export function EventsScreen() {
  const { data, isLoading, isError, refetch } = useMatchEventos();
  const responder = useResponderEvento();
  const agora = new Date();
  const { proximos, anteriores } = useMemo(() => separarEventos(data ?? []), [data]);

  const enviandoPara = responder.isPending ? responder.variables?.eventId : undefined;
  const cartao = (e: EventoComResposta) => (
    <CartaoDoEvento
      key={e.id}
      evento={e}
      agora={agora}
      enviando={enviandoPara === e.id}
      onResponder={(status) => responder.mutate({ eventId: e.id, status })}
    />
  );

  return (
    <div className="min-h-[var(--match-screen-min,100%)] bg-white">
      <ScreenHeader large title="Eventos" />

      {isLoading ? (
        <SkeletonCards
          count={3}
          columns={1}
          className="px-4 py-4"
          cardClassName="h-[176px] rounded-[20px]"
          label="Carregando eventos"
        />
      ) : isError ? (
        <EmptyState
          icon={<CalendarX className="h-7 w-7" />}
          title="Não foi possível carregar os eventos"
          action={
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-full bg-[var(--match-navy)] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Tentar de novo
            </button>
          }
        >
          Confira a internet e tente de novo.
        </EmptyState>
      ) : proximos.length === 0 && anteriores.length === 0 ? (
        <EmptyState icon={<CalendarDays className="h-7 w-7" />} title="Nenhum evento por enquanto">
          Quando a BRL marcar um evento do Match, ele aparece aqui para você confirmar presença.
        </EmptyState>
      ) : (
        <div className="space-y-6 px-4 py-4">
          {proximos.length > 0 ? (
            <Secao titulo="Próximos">{proximos.map(cartao)}</Secao>
          ) : (
            <p className="rounded-[20px] border border-dashed border-[var(--match-border)] px-4 py-5 text-center text-sm text-[var(--match-grey-medium)]">
              Nenhum evento marcado por enquanto. Os novos aparecem aqui.
            </p>
          )}
          {anteriores.length > 0 ? <Secao titulo="Anteriores">{anteriores.map(cartao)}</Secao> : null}
        </div>
      )}
    </div>
  );
}
