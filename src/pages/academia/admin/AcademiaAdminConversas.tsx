import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Info, MessageSquare, Search, UserRound } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ChatPainel } from "@/components/academia/ChatPainel";
import {
  useConversasDoStaff,
  useMensagensRealtime,
  type ConversaResumo,
} from "@/hooks/academia/useAcademiaMensagens";

/**
 * Inbox do time.
 *
 * CARTEIRA: cada aluno tem um CS designado por rodízio
 * (`matriculas.cs_user_id`), e só ele e os admins veem e respondem a conversa —
 * o filtro mora na RLS e na RPC, não aqui. O não-lido segue POR USUÁRIO
 * (`mensagem_leituras`), porque admin e CS leem a mesma conversa; foi o bug que
 * o CORE descobriu em produção no BRL-348.
 */
export default function AcademiaAdminConversas() {
  const { isStaff } = useAuthContext();
  const { data: conversas, isLoading } = useConversasDoStaff(!!isStaff);
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<string | null>(null);
  useMensagensRealtime();

  const filtradas = (conversas ?? []).filter((c) => {
    const t = busca.trim().toLowerCase();
    if (!t) return true;
    return (
      (c.aluno_nome ?? "").toLowerCase().includes(t) ||
      (c.aluno_email ?? "").toLowerCase().includes(t) ||
      (c.empresa ?? "").toLowerCase().includes(t)
    );
  });

  useEffect(() => {
    if (!filtradas.length) {
      setSelecionada(null);
      return;
    }
    if (!selecionada || !filtradas.some((c) => c.matricula_id === selecionada)) {
      setSelecionada(filtradas[0].matricula_id);
    }
  }, [filtradas, selecionada]);

  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  const aguardando = (conversas ?? []).filter((c) => c.nao_lidas > 0).length;
  const atual = filtradas.find((c) => c.matricula_id === selecionada) ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col p-4 md:p-6">
      <header className="mb-4 shrink-0">
        <h1 className="text-xl font-semibold">Conversas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Dúvidas dos alunos sobre conteúdo, atividades e plataforma.
        </p>
        {/* Dizer de quem é a lista evita a leitura errada de "estas são todas". */}
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Aqui aparecem as conversas dos alunos da <strong>sua carteira</strong> — admins veem
            todas. O aviso de não lida é seu: outra pessoa abrir não apaga o seu.
          </span>
        </p>
      </header>

      {isLoading ? (
        <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[22rem_1fr]">
          <Skeleton className="h-full w-full" />
          <Skeleton className="h-full w-full" />
        </div>
      ) : !conversas?.length ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhuma conversa ainda. Elas aparecem aqui quando um aluno escrever.
        </p>
      ) : (
        <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[22rem_1fr]">
          <section className="flex min-h-0 min-w-0 flex-col">
            <div className="mb-3 flex shrink-0 items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-8 pl-8 text-sm"
                  placeholder="Nome, e-mail ou empresa…"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>
              {aguardando > 0 && (
                <Badge variant="outline" className="shrink-0 gap-1 text-xs">
                  <MessageSquare className="h-3 w-3" />
                  {aguardando}
                </Badge>
              )}
            </div>

            <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
              {filtradas.map((c) => (
                <li key={c.matricula_id}>
                  <LinhaConversa
                    conversa={c}
                    selecionada={c.matricula_id === selecionada}
                    onSelecionar={() => setSelecionada(c.matricula_id)}
                  />
                </li>
              ))}
              {filtradas.length === 0 && (
                <li className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Ninguém com esse termo.
                </li>
              )}
            </ul>
          </section>

          <section className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
            {atual ? (
              <>
                <div className="shrink-0 border-b border-border px-4 py-3">
                  <p className="text-sm font-semibold">{atual.aluno_nome ?? atual.aluno_email}</p>
                  <p className="text-xs text-muted-foreground">{atual.empresa ?? "sem empresa"}</p>
                </div>
                <ChatPainel
                  key={atual.matricula_id}
                  matriculaId={atual.matricula_id}
                  comoStaff
                  vazio="Nenhuma mensagem nesta conversa."
                />
              </>
            ) : (
              <p className="p-8 text-center text-sm text-muted-foreground">Escolha uma conversa.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function LinhaConversa({
  conversa,
  selecionada,
  onSelecionar,
}: {
  conversa: ConversaResumo;
  selecionada: boolean;
  onSelecionar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelecionar}
      className={cn(
        "w-full rounded-lg border bg-card p-3 text-left transition-colors",
        selecionada ? "border-brl-primary bg-brl-primary/5" : "border-border hover:bg-muted/40",
      )}
    >
      <div className="flex items-start gap-2">
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">
            {conversa.aluno_nome ?? conversa.aluno_email ?? "—"}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {conversa.ultimo_autor === "staff" && "Você: "}
            {conversa.ultima_mensagem}
          </p>
        </div>
        {conversa.nao_lidas > 0 && (
          <span className="mt-0.5 flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brl-primary px-1.5 text-[10px] font-semibold text-white">
            {conversa.nao_lidas}
          </span>
        )}
      </div>
      <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
        {formatDistanceToNowStrict(new Date(conversa.ultima_em), {
          locale: ptBR,
          addSuffix: true,
        })}
        {" · "}
        {conversa.cs_nome ? `CS: ${conversa.cs_nome}` : "Sem CS designado"}
      </p>
    </button>
  );
}
