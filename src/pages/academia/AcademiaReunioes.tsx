import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format, parseISO, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { motion, useReducedMotion } from "framer-motion";
import { CalendarClock, CheckCircle2, ClipboardList, FileText, Loader2, MessageSquare, Video } from "lucide-react";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";
import { ACADEMIA_CONFETTI_COLORS } from "@/lib/academia/marca";
import { SeloConquista } from "@/components/academia/SeloConquista";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BookingCalendar,
  poolSlotsToAggregated,
} from "@/components/booking/BookingCalendar";
import type { AggregatedTimeSlot } from "@/hooks/useAggregatedAvailability";
import { FaixaJornada } from "@/components/academia/FaixaJornada";
import { AtaDevolutiva } from "@/components/academia/AtaDevolutiva";
import { PreparacaoDevolutiva } from "@/components/academia/PreparacaoDevolutiva";
import { useMinhaAreaDaDor } from "@/hooks/academia/useAcademiaDiagnostico";
import { nomeDaArea, preparacaoPara } from "@/lib/academia/preparacao-devolutiva";
import { CartaoCertificado } from "@/components/academia/CartaoCertificado";
import { useMinhasAtas } from "@/hooks/academia/useAcademiaAta";
import { AtaDownloadButton } from "@/components/academia/pdf/AtaDownloadButton";
import { ConversasComAEquipe } from "@/components/academia/ConversasComAEquipe";
import {
  useMarcarDevolutiva,
  useMinhaDevolutiva,
  useSlotsDevolutiva,
} from "@/hooks/academia/useAcademiaReunioes";

/**
 * Reuniões do aluno.
 *
 * Hoje só a devolutiva do diagnóstico: 1 hora com um professor especialista,
 * pelo menos 3 dias depois do diagnóstico (RN01 do briefing). A reunião de
 * conclusão e as avulsas com o CS entram depois, e é esta tela que cresce.
 *
 * O calendário é reuso puro do `BookingCalendar`, que já serve o Vanguard, a
 * entrevista do dono e a página pública do líder. Não copiar o `CoreReagendar`,
 * que reimplementou a grade inline e é o contra-exemplo vivo do repositório.
 */
export default function AcademiaReunioes() {
  const navigate = useNavigate();
  const { data: devolutiva, isLoading: carregandoMinha } = useMinhaDevolutiva();
  const { data: atas = [] } = useMinhasAtas();
  // A devolutiva é a que decide se a preparação ainda faz sentido; as conversas
  // com o CS não substituem esse marco.
  const ataDaDevolutiva = atas.find((a) => a.kind === "devolutiva");

  // A preparação sai da área em que o aluno foi pior no diagnóstico — a MESMA
  // que escolheu o professor desta reunião. Uma chamada só, ao servidor: esta
  // tela já montou a área sozinha a partir de blocos e notas, e a conta saiu
  // daqui quando ela passou a decidir com quem o aluno conversa.
  const { data: dor } = useMinhaAreaDaDor();
  const preparacao = useMemo(() => preparacaoPara(dor), [dor]);

  // Só busca horários quando não há reunião: quem já marcou não precisa da
  // grade, e a chamada acorda o Google Calendar de cada professor à toa.
  const semReuniao = !carregandoMinha && !devolutiva;
  const { data: disponibilidade, isLoading: carregandoSlots } = useSlotsDevolutiva(semReuniao);
  const marcar = useMarcarDevolutiva();

  const [dataEscolhida, setDataEscolhida] = useState<Date | null>(null);
  const [slotEscolhido, setSlotEscolhido] = useState<AggregatedTimeSlot | null>(null);
  const semMovimento = useReducedMotion();

  // Marcar a devolutiva é a segunda maior conquista do programa — e até agora
  // era a única troca de tela sem nada, enquanto uma aula de 8 minutos soltava
  // confete. O gatilho é state efêmero: quem volta para ver o horário não
  // precisa da festa de novo.
  const [celebrar, setCelebrar] = useState(false);
  useVanguardConfetti(celebrar, {
    colors: ACADEMIA_CONFETTI_COLORS,
    duration: 2600,
    initialParticleCount: 100,
    autoDismissMs: 2800,
    onAutoDismiss: () => setCelebrar(false),
  });

  const slots = disponibilidade?.slots ?? [];
  const datas = useMemo(() => poolSlotsToAggregated(slots), [slots]);

  // A data mínima vem do servidor (3 dias depois do diagnóstico) — o calendário
  // não deve deixar navegar para trás dela.
  const dataMinima = disponibilidade?.data_minima
    ? startOfDay(parseISO(disponibilidade.data_minima))
    : startOfDay(new Date());

  async function confirmar() {
    if (!dataEscolhida || !slotEscolhido) return;
    await marcar.mutateAsync({
      session_date: format(dataEscolhida, "yyyy-MM-dd"),
      start_time: slotEscolhido.time,
      end_time: slotEscolhido.endTime,
    });
    setDataEscolhida(null);
    setSlotEscolhido(null);
    setCelebrar(true);
  }

  if (carregandoMinha) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  // ── Já marcada ────────────────────────────────────────────────────────────
  if (devolutiva) {
    const quando = parseISO(`${devolutiva.session_date}T${devolutiva.start_time}`);
    // A reunião já passou? Até esta entrega a pergunta não existia: a RPC
    // filtrava `scheduled|confirmed`, então a devolutiva realizada SUMIA e a
    // tela voltava a oferecer agendamento de uma conversa que já tinha
    // acontecido — levando a ata junto. Agora ela fica, e a tela precisa falar
    // no tempo certo.
    const terminou = parseISO(`${devolutiva.session_date}T${devolutiva.end_time}`);
    const jaAconteceu = terminou.getTime() < Date.now();
    return (
      // Mesmo centro do calendário: sem isto, confirmar o horário faria o
      // conteúdo saltar para o topo.
      <div className="flex min-h-full items-center justify-center p-4 md:p-6">
        <div className="w-full max-w-3xl space-y-6">
        {/* Quando existe, vem primeiro: é o fecho do programa. Só aparece
            para quem concluiu — a RPC filtra. */}
        <CartaoCertificado />

        <FaixaJornada
          titulo="Sua devolutiva"
          resumo={jaAconteceu ? "Realizada" : `Com ${devolutiva.consultor_nome}`}
        />

        <motion.section
          initial={semMovimento ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 24 }}
          className="academia-vidro rounded-xl p-6"
        >
          {/* O selo só aparece no instante em que o aluno acaba de marcar —
              depois some, e o cartão volta a ser informação. */}
          {celebrar && (
            <SeloConquista icone={CheckCircle2} className="mx-auto mb-4 w-fit" />
          )}
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarClock className="h-4 w-4 text-brl-primary" />
            {format(quando, "EEEE, d 'de' MMMM", { locale: ptBR })}
          </p>
          <p className="mt-1 text-2xl font-semibold">
            {devolutiva.start_time.slice(0, 5)} às {devolutiva.end_time.slice(0, 5)}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            {jaAconteceu ? (
              <>
                Sua devolutiva com {devolutiva.consultor_nome} já aconteceu. O relatório do
                diagnóstico está liberado para download na tela do diagnóstico.
              </>
            ) : (
              <>
                Uma hora com {devolutiva.consultor_nome}
                {/* A ÁREA ao lado do nome é o que torna visível a designação: o
                    consultor não é o próximo da fila geral, é o especialista da
                    dor que o diagnóstico apontou. Sem isso o aluno lê um nome
                    qualquer e a escolha parece sorteio.
                    Sai quando a área não foi identificada — aí a fila foi mesmo
                    a geral, e dizer "consultor de" sem área seria invenção. */}
                {preparacao.titulo ? `, consultor de ${preparacao.titulo}` : ""}, que vai
                apresentar seu plano de estudo e desenvolvimento para os próximos 6 meses.
              </>
            )}
          </p>

          {jaAconteceu ? (
            <Button variant="outline" className="mt-5 gap-2" onClick={() => navigate("/academia/diagnostico")}>
              <FileText className="h-4 w-4" />
              Ver meu relatório
            </Button>
          ) : devolutiva.meeting_url ? (
            <Button asChild className="mt-5 gap-2">
              <a href={devolutiva.meeting_url} target="_blank" rel="noopener noreferrer">
                <Video className="h-4 w-4" />
                Entrar na reunião
              </a>
            </Button>
          ) : (
            // O link é criado logo depois do agendamento. Se ele demorar, a
            // reunião continua de pé — dizer isso evita o aluno achar que o
            // agendamento falhou.
            <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Preparando o link da reunião. Sua vaga já está garantida.
            </p>
          )}

          {!jaAconteceu && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">Precisa reagendar?</p>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={() => navigate("/academia/suporte")}
              >
                <MessageSquare className="h-4 w-4" />
                Fale com a equipe
              </Button>
            </div>
          )}
        </motion.section>

        {/* Só aparece depois que o professor revisou e liberou — a RPC filtra
            por `approved` no servidor, então não depende desta tela lembrar. */}
        {/* A preparação vive entre a ação primária (entrar na reunião) e o que
            sobra dela (a ata) — a ordem da tela é a ordem do tempo.
            Some quando a ata existe: com a reunião já feita, "antes da conversa"
            vira dever de casa vencido. */}
        {!ataDaDevolutiva && !jaAconteceu && (
          <PreparacaoDevolutiva preparacao={preparacao} />
        )}

        {/* Uma seção por ata, da mais recente para a mais antiga. Antes daqui o
            aluno via UMA — e, com a conversa avulsa do CS existindo, a mais
            recente passaria a ser a do CS, ocupando o lugar da devolutiva. 
            

            */}
        {atas.map((a) => (
          <section key={a.meeting_id} className="academia-vidro rounded-xl p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {a.kind === "devolutiva"
                  ? "O que ficou combinado na devolutiva"
                  : a.kind === "conclusao"
                    ? "O que ficou combinado na conclusão"
                    : a.titulo || "O que ficou combinado"}
              </h2>
              <AtaDownloadButton
                ata={a.ata}
                data={a.session_date}
                kind={a.kind}
                titulo={a.titulo}
                professor={a.consultor_nome}
              />
            </div>
            <AtaDevolutiva
              ata={a.ata}
              data={a.session_date}
              professor={a.consultor_nome}
            />
          </section>
        ))}

        <ConversasComAEquipe />
        </div>
      </div>
    );
  }

  // ── Diagnóstico pendente ──────────────────────────────────────────────────
  if (disponibilidade?.motivo === "diagnostico_pendente") {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <ClipboardList className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">A devolutiva vem depois do diagnóstico</h2>
        <p className="text-sm text-muted-foreground">
          Responda o diagnóstico da sua empresa para o consultor ter o que analisar. Depois
          disso você escolhe o horário aqui.
        </p>
        <Button size="sm" onClick={() => navigate("/academia/diagnostico")}>
          Ir para o diagnóstico
        </Button>
        {/* Uma conversa com o CS pode existir ANTES do diagnóstico — é
            justamente quando o aluno mais precisa de ajuda. */}
        <div className="w-full max-w-3xl pt-4 text-left">
          <ConversasComAEquipe />
        </div>
      </div>
    );
  }

  // ── Sem horário nenhum ────────────────────────────────────────────────────
  //
  // A devolutiva é com o especialista da área em que o aluno foi pior, e é
  // ESTRITA: não existe cair com alguém de outra área. Então a tela vazia tem
  // duas causas, e elas pedem coisas diferentes do aluno — uma é esperar, a
  // outra é falar com a equipe, porque nenhuma espera resolve.
  if (!carregandoSlots && datas.length === 0) {
    const semEspecialista = disponibilidade?.motivo === "sem_professor_da_area";
    const areaDaConversa = nomeDaArea(disponibilidade?.area);
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <CalendarClock className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">
          {semEspecialista
            ? "Estamos escolhendo seu consultor"
            : "Nenhum horário disponível agora"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {semEspecialista ? (
            <>
              Seu diagnóstico apontou{" "}
              {areaDaConversa ? (
                <strong className="font-medium">{areaDaConversa}</strong>
              ) : (
                "a área"
              )}{" "}
              como o ponto mais crítico, e a devolutiva é com um consultor dessa área. A
              equipe já está organizando a agenda — fale com a gente aqui embaixo para
              encaixar seu horário.
            </>
          ) : (
            <>
              O consultor da sua área está com a agenda cheia nos próximos dias. Tente de
              novo em breve, ou fale com seu CS para encaixar um horário.
            </>
          )}
        </p>
        <div className="w-full max-w-3xl pt-4 text-left">
          <ConversasComAEquipe />
        </div>
      </div>
    );
  }

  // ── Escolher horário ──────────────────────────────────────────────────────
  return (
    // Centrado na vertical, como a página da entrevista do dono no CORE.
    // `min-h-full` em vez de `h-full`: o <main> do layout tem altura definida
    // (é `flex-1` dentro de um shell `h-screen`), então isto centraliza de
    // verdade — e deixa o conteúdo crescer e rolar em telas baixas, em vez de
    // cortar o rodapé do calendário.
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-4 md:p-6">
      <BookingCalendar
        title="Devolutiva do diagnóstico"
        subtitle="Academia Empresarial do Gestor"
        badge="1 hora"
        // O NOME continua escondido — mostrar antes criaria a expectativa de
        // escolher a pessoa, e quem escolhe é o rodízio. A ÁREA aparece: ela é a
        // promessa da reunião ("você vai falar com quem entende de Financeiro"),
        // e é o que os horários oferecidos de fato significam.
        hostName={
          nomeDaArea(disponibilidade?.area)
            ? `Consultor de ${nomeDaArea(disponibilidade?.area)}`
            : "Consultores BRL"
        }
        isLoading={carregandoSlots}
        aggregatedDates={datas}
        minDate={dataMinima}
        selectedDate={dataEscolhida}
        onSelectDate={(d) => {
          setDataEscolhida(d);
          setSlotEscolhido(null);
        }}
        selectedSlot={slotEscolhido}
        onSelectSlot={setSlotEscolhido}
        onConfirm={confirmar}
        isConfirming={marcar.isPending}
        confirmLabel="Confirmar devolutiva"
        confirmingLabel="Marcando..."
        sidebarExtra={
          <p className="text-xs text-muted-foreground">
            A devolutiva acontece pelo menos 3 dias depois do diagnóstico, para o consultor
            analisar suas respostas antes da conversa.
          </p>
        }
      />
      <div className="w-full max-w-3xl">
        <ConversasComAEquipe />
      </div>
    </div>
  );
}
