import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Bot,
  Construction,
  File,
  FileSpreadsheet,
  FileText,
  Plus,
  Send,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Mock NotebookLM dentro do CORE — duas colunas (Sources à esquerda,
 * Chat à direita) que vão consumir, no futuro:
 *   - Documentos enviados pelo cliente (DRE, contratos, mapa de processos…)
 *   - Materiais internos da consultoria (notas, briefings, planos)
 *   - IA cross-document com citações inline, prompt contextualizado pelo
 *     momento atual do CORE (fase do ciclo, pilar foco, etc.)
 *
 * Por enquanto é só UI — nada de upload real, nada de IA. Banner "em
 * construção" deixa explícito pro user que é mockup. Backend (storage,
 * embeddings, edge function RAG com Claude) vem em entrega separada.
 *
 * Escopo: por **empresa** (companyId) — documentos vivem no acervo da
 * empresa, não fragmentados por engagement/ciclo.
 */
interface CoreDocumentosIATabProps {
  companyId: string;
  companyName: string;
}

interface MockDoc {
  id: string;
  name: string;
  type: "pdf" | "xlsx" | "docx" | "md" | "csv";
  size: string;
  uploaded_at: string;
  uploaded_by: string;
}

const MOCK_CLIENT_DOCS: MockDoc[] = [
  {
    id: "c1",
    name: "DRE_2025.pdf",
    type: "pdf",
    size: "412 KB",
    uploaded_at: "12/03/2026",
    uploaded_by: "Cliente",
  },
  {
    id: "c2",
    name: "Pipeline_Comercial_Q1.xlsx",
    type: "xlsx",
    size: "78 KB",
    uploaded_at: "08/03/2026",
    uploaded_by: "Cliente",
  },
  {
    id: "c3",
    name: "Mapa_de_Processos.pdf",
    type: "pdf",
    size: "1.2 MB",
    uploaded_at: "02/03/2026",
    uploaded_by: "Cliente",
  },
  {
    id: "c4",
    name: "Contrato_2026.pdf",
    type: "pdf",
    size: "320 KB",
    uploaded_at: "27/02/2026",
    uploaded_by: "Cliente",
  },
  {
    id: "c5",
    name: "Manual_de_Cargos.docx",
    type: "docx",
    size: "92 KB",
    uploaded_at: "20/02/2026",
    uploaded_by: "Cliente",
  },
];

const MOCK_INTERNAL_DOCS: MockDoc[] = [
  {
    id: "i1",
    name: "Diagnostico_Imersao.md",
    type: "md",
    size: "18 KB",
    uploaded_at: "15/03/2026",
    uploaded_by: "Rafaela Maria",
  },
  {
    id: "i2",
    name: "Notas_Quinzenal_Mar.md",
    type: "md",
    size: "9 KB",
    uploaded_at: "10/03/2026",
    uploaded_by: "Juliano Alves",
  },
  {
    id: "i3",
    name: "Plano_de_Acao_Cycle1.md",
    type: "md",
    size: "26 KB",
    uploaded_at: "05/03/2026",
    uploaded_by: "Kamila Aguiar",
  },
];

interface MockCitation {
  doc_name: string;
  page?: number;
  section?: string;
}

interface MockMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: MockCitation[];
}

function buildMockMessages(companyName: string): MockMessage[] {
  return [
    {
      id: "m1",
      role: "user",
      content: `Qual o principal risco financeiro de ${companyName} no momento?`,
    },
    {
      id: "m2",
      role: "assistant",
      content:
        "Analisando o DRE de 2025 cruzado com o pipeline comercial do Q1, o risco mais relevante hoje é a **concentração de receita em 3 clientes que respondem por 62% do faturamento**. O fluxo de caixa fica vulnerável caso qualquer um desses contratos vença sem renovação. Recomendado revisar antecedência dos contratos no manual de cargos da área comercial e definir meta de diversificação no ciclo atual da Execução Guiada.",
      citations: [
        { doc_name: "DRE_2025.pdf", page: 3 },
        { doc_name: "Pipeline_Comercial_Q1.xlsx", section: "Tab Clientes" },
        { doc_name: "Plano_de_Acao_Cycle1.md", section: "KR Receita" },
      ],
    },
    {
      id: "m3",
      role: "user",
      content: "E onde estão os gargalos no processo de vendas?",
    },
    {
      id: "m4",
      role: "assistant",
      content:
        "O Mapa de Processos mostra que a etapa de **qualificação leva em média 14 dias** — duas vezes a duração das demais. A nota da última quinzenal cita que a área comercial não tem playbook formal de qualificação, o que explica a variabilidade. Sugestão: priorizar a construção do playbook como entregável do pilar Receita no próximo ciclo.",
      citations: [
        { doc_name: "Mapa_de_Processos.pdf", page: 8 },
        { doc_name: "Notas_Quinzenal_Mar.md", section: "Bloco Comercial" },
      ],
    },
  ];
}

const SUGGESTED_QUESTIONS = [
  "Quais os principais riscos no DRE?",
  "Onde está o gargalo do funil comercial?",
  "Resumo da última quinzenal",
  "Compare metas do ciclo com o realizado",
  "Quem são os clientes-chave da receita?",
];

export function CoreDocumentosIATab({
  companyId: _companyId,
  companyName,
}: CoreDocumentosIATabProps) {
  const messages = buildMockMessages(companyName);

  return (
    <div className="space-y-4">
      {/* Banner em construção */}
      <div className="flex items-start gap-3 rounded-xl border border-dashed border-amber-500/30 bg-amber-500/[0.06] px-4 py-3">
        <Construction className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-amber-300">
            Em construção · mockup de UI
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            A IA ainda não está conectada aos documentos. Esta tela é uma
            prévia da experiência futura — quando o backend estiver pronto, o
            chat vai responder com base nos documentos reais da empresa
            cruzados com o momento atual no CORE.
          </p>
        </div>
      </div>

      {/* Grid principal — sources + chat */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
        {/* ───────── Sources Panel ───────── */}
        <Card className="flex flex-col rounded-xl">
          <CardHeader className="pb-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Documentos
              </CardTitle>
              <Button
                size="sm"
                variant="outline"
                disabled
                className="h-7 text-xs gap-1"
                title="Em breve"
              >
                <Plus className="h-3 w-3" />
                Adicionar
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Acervo da empresa que alimenta a IA. Por enquanto, lista mockada.
            </p>
          </CardHeader>
          <CardContent className="space-y-4 pb-4">
            <DocSection
              label="Enviados pelo cliente"
              count={MOCK_CLIENT_DOCS.length}
              docs={MOCK_CLIENT_DOCS}
            />
            <DocSection
              label="Materiais da consultoria"
              count={MOCK_INTERNAL_DOCS.length}
              docs={MOCK_INTERNAL_DOCS}
            />
          </CardContent>
        </Card>

        {/* ───────── Chat Panel ───────── */}
        <Card className="flex min-h-[60vh] min-w-0 flex-col rounded-xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Pergunte sobre {companyName}
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              A IA vai analisar os documentos do acervo e cruzar com o
              momento atual da empresa no CORE.
            </p>
          </CardHeader>

          {/* Sugestões */}
          <div className="px-6 pb-3 flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled
                title="Em breve"
                className="px-3 py-1 rounded-full border border-border bg-background text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <CardContent className="flex-1 overflow-y-auto px-6 py-3 space-y-4 border-t">
            {messages.map((m) => (
              <ChatMessage key={m.id} message={m} />
            ))}
          </CardContent>

          {/* Input (placeholder) */}
          <div className="border-t shrink-0 p-3 flex items-center gap-2">
            <Input
              disabled
              placeholder="Em breve: pergunte algo sobre os documentos..."
              className="flex-1"
            />
            <Button disabled size="icon" className="shrink-0">
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─────────── Sources subcomponents ───────────

function DocSection({
  label,
  count,
  docs,
}: {
  label: string;
  count: number;
  docs: MockDoc[];
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </p>
        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
          {count}
        </Badge>
      </div>
      <ul className="space-y-1.5">
        {docs.map((d) => (
          <DocRow key={d.id} doc={d} />
        ))}
      </ul>
    </div>
  );
}

function DocRow({ doc }: { doc: MockDoc }) {
  const { Icon, color } = iconForType(doc.type);
  return (
    <li className="flex items-start gap-2 p-2 rounded-md hover:bg-accent/50 transition-colors cursor-pointer">
      <Icon className={cn("h-4 w-4 shrink-0 mt-0.5", color)} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium truncate">{doc.name}</p>
        <p className="text-[10px] text-muted-foreground truncate">
          {doc.size} · {doc.uploaded_at} · {doc.uploaded_by}
        </p>
      </div>
    </li>
  );
}

function iconForType(type: MockDoc["type"]): {
  Icon: typeof FileText;
  color: string;
} {
  switch (type) {
    case "pdf":
      return { Icon: FileText, color: "text-red-400" };
    case "xlsx":
    case "csv":
      return { Icon: FileSpreadsheet, color: "text-emerald-400" };
    case "docx":
      return { Icon: FileText, color: "text-sky-400" };
    case "md":
      return { Icon: FileText, color: "text-violet-400" };
    default:
      return { Icon: File, color: "text-muted-foreground" };
  }
}

// ─────────── Chat subcomponents ───────────

function ChatMessage({ message }: { message: MockMessage }) {
  if (message.role === "user") {
    return (
      <div className="flex items-start gap-2 justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-primary/15 text-foreground px-4 py-2 text-sm">
          {message.content}
        </div>
        <Avatar className="h-7 w-7 shrink-0">
          <AvatarFallback className="text-[10px] bg-muted">VC</AvatarFallback>
        </Avatar>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <Avatar className="h-7 w-7 shrink-0">
        <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
          <Bot className="h-3.5 w-3.5" />
        </AvatarFallback>
      </Avatar>
      <div className="max-w-[80%] space-y-2">
        <div className="rounded-2xl rounded-tl-sm bg-muted/60 text-foreground px-4 py-2 text-sm whitespace-pre-wrap">
          {message.content}
        </div>
        {message.citations && message.citations.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {message.citations.map((c, i) => (
              <Badge
                key={i}
                variant="outline"
                className="text-[10px] gap-1 font-normal"
              >
                <span className="text-muted-foreground">[{i + 1}]</span>
                <FileText className="h-2.5 w-2.5" />
                {c.doc_name}
                {c.page ? (
                  <span className="text-muted-foreground">· pg {c.page}</span>
                ) : null}
                {c.section ? (
                  <span className="text-muted-foreground">· {c.section}</span>
                ) : null}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
