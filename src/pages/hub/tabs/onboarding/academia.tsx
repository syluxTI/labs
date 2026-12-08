// Alunos da Academia Empresarial do Gestor na aba Onboarding do Hub.
//
// O aluno da Academia não passa pelo formulário pós-contrato do ClickSign: ele
// entra pelo convite do CS (Liberar acesso › Enviar convite), que cria/escolhe
// a empresa e libera o produto nela; o cadastro cria a matrícula. Esta parte da
// aba mostra esse caminho, uma linha por aluno (ou por convite ainda sem
// matrícula), com as datas que o CS procura: convite, conta, acesso liberado e
// os dias em que a pessoa entrou na Academia.
//
// Dados via RPC list_onboarding_academia (mesmo gate de leitura da aba:
// admin, CS e consultor). Só leitura: os dados da pessoa se corrigem na aba
// Usuários.

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Building2, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatDateTime, formatIsoDate } from "./format";

export const ACADEMIA_PRODUCT_LABEL = "Academia Empresarial do Gestor";

export interface AcademiaRow {
  linha_key: string;
  user_id: string | null;
  matricula_id: string | null;
  invite_id: string | null;
  nome: string | null;
  email: string | null;
  empresa: string | null;
  company_id: string | null;
  /** ativa | pausada | concluida | cancelada; sem matrícula: convite_enviado | convite_aberto | aguardando_acesso. */
  status: string;
  etapa: string | null;
  progresso_pct: number | null;
  convite_enviado_em: string | null;
  convite_aberto_em: string | null;
  convite_enviado_por: string | null;
  produtos_liberados_em: string | null;
  produtos_erro: string | null;
  conta_criada_em: string | null;
  ultimo_login_em: string | null;
  acesso_liberado_em: string | null;
  trilha_aberta_em: string | null;
  concluida_em: string | null;
  primeiro_acesso_em: string | null;
  ultimo_acesso_em: string | null;
  dias_com_acesso: number | null;
  cs_nome: string | null;
  acesso_expira_em: string | null;
}

const ACADEMIA_STATUS_META: Record<string, { label: string; color: string }> = {
  ativa: { label: "Acesso liberado", color: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" },
  concluida: { label: "Concluiu a Academia", color: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" },
  pausada: { label: "Acesso pausado", color: "border-amber-500/30 bg-amber-500/15 text-amber-300" },
  cancelada: { label: "Acesso revogado", color: "border-red-500/30 bg-red-500/15 text-red-300" },
  convite_enviado: { label: "Convite enviado", color: "border-sky-500/30 bg-sky-500/15 text-sky-300" },
  convite_aberto: { label: "Convite aberto", color: "border-sky-500/30 bg-sky-500/15 text-sky-300" },
  aguardando_acesso: { label: "Cadastrado, sem acesso", color: "border-amber-500/30 bg-amber-500/15 text-amber-300" },
};

const ETAPA_LABEL: Record<string, string> = {
  boas_vindas: "Boas-vindas",
  diagnostico: "Diagnóstico",
  devolutiva: "Devolutiva",
  trilha: "Trilha",
  concluida: "Concluída",
};

export function academiaPersonName(row: AcademiaRow): string {
  return row.nome?.trim() || row.email || "Sem nome";
}

/** A data que a lista mostra e ordena: o acesso liberado ou, antes dele, o convite. */
export function academiaListDate(row: AcademiaRow): { iso: string | null; caption: string } {
  if (row.acesso_liberado_em) return { iso: row.acesso_liberado_em, caption: "acesso liberado" };
  if (row.convite_enviado_em) return { iso: row.convite_enviado_em, caption: "convite enviado" };
  return { iso: null, caption: "" };
}

export function AcademiaStatusBadge({ status }: { status: string }) {
  const meta = ACADEMIA_STATUS_META[status] ?? {
    label: status,
    color: "border-border text-muted-foreground",
  };
  return (
    <Badge variant="outline" className={`text-[10px] ${meta.color}`}>
      {meta.label}
    </Badge>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-border/60 py-2 last:border-b-0 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] sm:gap-4">
      <span className="min-w-0 break-words text-[11px] leading-snug text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 whitespace-pre-wrap break-words text-[12px] text-foreground">
        {children}
      </span>
    </div>
  );
}

function dateOnly(value: string | null): string {
  return value ? formatIsoDate(value) : "—";
}

interface AcademiaDrawerProps {
  row: AcademiaRow;
  /** Aba do Hub para onde apontar a conta (varia por papel). */
  usersTabId: string;
  onClose: () => void;
}

export function AcademiaDrawer({ row, usersTabId, onClose }: AcademiaDrawerProps) {
  const matriculado = !!row.matricula_id;
  const dias = row.dias_com_acesso ?? 0;

  return (
    <SheetContent
      side="right"
      className="hub-drawer core-theme dark w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
    >
      <SheetHeader className="sr-only">
        <SheetTitle>Onboarding da Academia</SheetTitle>
        <SheetDescription>Convite e acesso do aluno selecionado</SheetDescription>
      </SheetHeader>

      <div className="space-y-4 p-5 text-foreground">
        {/* Cabeçalho */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-medium">{academiaPersonName(row)}</h3>
            <AcademiaStatusBadge status={row.status} />
            {row.etapa && (
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                Etapa: {ETAPA_LABEL[row.etapa] ?? row.etapa}
              </Badge>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3 w-3" /> {row.empresa || "Sem empresa"}
            </span>
            <span>{row.email || "—"}</span>
            <span>{ACADEMIA_PRODUCT_LABEL}</span>
            {row.acesso_liberado_em ? (
              <span>Acesso liberado em {formatDateTime(row.acesso_liberado_em)}</span>
            ) : (
              row.convite_enviado_em && (
                <span>Convite enviado em {formatDateTime(row.convite_enviado_em)}</span>
              )
            )}
            {row.acesso_expira_em && (
              <span>Acesso válido até {formatIsoDate(row.acesso_expira_em)}</span>
            )}
          </p>
          {row.produtos_erro && (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
              Liberação do convite: {row.produtos_erro}
            </p>
          )}
        </div>

        {!matriculado && (
          <div className="rounded-lg border border-border bg-muted/40 p-4 text-[12px] text-muted-foreground">
            {row.status === "aguardando_acesso"
              ? "Esta pessoa já tem conta no BRLabs, mas ainda não tem matrícula na Academia."
              : "Esta pessoa ainda não se cadastrou pelo convite."}
          </div>
        )}

        <div className="rounded-lg border border-border bg-muted/40 p-4">
          <h4 className="mb-1 text-[12px] font-medium text-foreground">Convite e acesso</h4>
          <InfoRow label="Convite enviado em">
            {row.convite_enviado_em
              ? `${formatDateTime(row.convite_enviado_em)}${
                  row.convite_enviado_por ? ` por ${row.convite_enviado_por}` : ""
                }`
              : "Sem convite da Academia"}
          </InfoRow>
          {row.convite_enviado_em && (
            <InfoRow label="Convite aberto em">{formatDateTime(row.convite_aberto_em)}</InfoRow>
          )}
          <InfoRow label="Conta criada em">{formatDateTime(row.conta_criada_em)}</InfoRow>
          {row.convite_enviado_em && (
            <InfoRow label="Produtos do convite liberados em">
              {formatDateTime(row.produtos_liberados_em)}
            </InfoRow>
          )}
          <InfoRow label="Acesso à Academia liberado em">
            {formatDateTime(row.acesso_liberado_em)}
          </InfoRow>
          <InfoRow label="Último login no BRLabs">{formatDateTime(row.ultimo_login_em)}</InfoRow>
          {matriculado && (
            <>
              <InfoRow label="Primeiro acesso à Academia">{dateOnly(row.primeiro_acesso_em)}</InfoRow>
              <InfoRow label="Último acesso à Academia">{dateOnly(row.ultimo_acesso_em)}</InfoRow>
              <InfoRow label="Dias com acesso à Academia">
                {dias === 0 ? "Ainda não entrou" : dias === 1 ? "1 dia" : `${dias} dias`}
              </InfoRow>
            </>
          )}
        </div>

        {matriculado && (
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <h4 className="mb-1 text-[12px] font-medium text-foreground">Trilha</h4>
            <InfoRow label="Etapa">{row.etapa ? ETAPA_LABEL[row.etapa] ?? row.etapa : "—"}</InfoRow>
            <InfoRow label="Progresso">
              {row.progresso_pct != null ? `${Math.round(Number(row.progresso_pct))}%` : "—"}
            </InfoRow>
            <InfoRow label="Trilha aberta em">{formatDateTime(row.trilha_aberta_em)}</InfoRow>
            <InfoRow label="Concluída em">{formatDateTime(row.concluida_em)}</InfoRow>
            <InfoRow label="CS responsável">{row.cs_nome || "—"}</InfoRow>
          </div>
        )}

        {row.user_id && (
          <Link
            to={{ hash: usersTabId }}
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-primary"
          >
            <ExternalLink className="h-3 w-3" /> Ver a conta na aba{" "}
            {usersTabId === "usuarios" ? "Usuários" : "Clientes"}
          </Link>
        )}
      </div>
    </SheetContent>
  );
}
