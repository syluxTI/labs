import {
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Handshake,
  Landmark,
  Network,
  Target,
  type LucideIcon,
} from "lucide-react";

export interface AnexoDoEntregavel {
  rotulo: string;
  arquivo: string;
  formato: "pdf" | "docx" | "xlsx";
  icone: LucideIcon;
}

export type ComponenteDoEntregavel = "demonstracoes-financeiras" | "indicadores-comerciais";

export interface Entregavel {
  id: string;
  titulo: string;
  resumo: string;
  icone: LucideIcon;
  matiz: number;
  pagina?: string;
  componente?: ComponenteDoEntregavel;
  anexos?: AnexoDoEntregavel[];
}

const BASE = "/academia/entregaveis";

export const ENTREGAVEIS: Entregavel[] = [
  {
    id: "plano-estrategico",
    titulo: "Plano Estratégico",
    resumo: "Onde a empresa quer chegar nos próximos anos e o que vai levá-la até lá.",
    icone: Target,
    matiz: 152,
    pagina: `${BASE}/plano-estrategico.html`,
  },
  {
    id: "plano-de-negocios",
    titulo: "Plano de Negócios",
    resumo: "Como a empresa cria, entrega e captura valor, com números que sustentam a história.",
    icone: Briefcase,
    matiz: 200,
    pagina: `${BASE}/plano-de-negocios.html`,
  },
  {
    id: "playbook-comercial",
    titulo: "Playbook Comercial",
    resumo:
      "O jeito de vender da empresa e o painel que mede o funil: leads, reuniões, vendas e meta.",
    icone: Handshake,
    matiz: 24,
    componente: "indicadores-comerciais",
    anexos: [
      {
        rotulo: "Modelo do playbook",
        arquivo: `${BASE}/arquivos/modelo-playbook-comercial.docx`,
        formato: "docx",
        icone: FileText,
      },
    ],
  },
  {
    id: "calendario-editorial",
    titulo: "Calendário Editorial",
    resumo: "O que a empresa vai dizer, para quem, em qual canal e em que ritmo.",
    icone: CalendarDays,
    matiz: 280,
    pagina: `${BASE}/calendario-editorial.html`,
    anexos: [
      {
        rotulo: "Guia do calendário em PDF",
        arquivo: `${BASE}/arquivos/calendario-editorial.pdf`,
        formato: "pdf",
        icone: FileText,
      },
    ],
  },
  {
    id: "organograma",
    titulo: "Organograma",
    resumo: "Quem responde a quem e quem cuida do quê, sem zonas cinzentas.",
    icone: Network,
    matiz: 190,
    pagina: `${BASE}/organograma.html`,
  },
  {
    id: "demonstracoes-financeiras",
    titulo: "Demonstrações Financeiras",
    resumo:
      "Os saldos do Balanço e da DRE de dois exercícios, o orçamento e as análises calculadas sozinhas.",
    icone: Landmark,
    matiz: 215,
    componente: "demonstracoes-financeiras",
  },
  {
    id: "diagnostico-final",
    titulo: "Diagnóstico Final",
    resumo: "A fotografia da empresa ao fim do programa, comparada com a de entrada.",
    icone: ClipboardCheck,
    matiz: 120,
  },
];

export function entregavelPorId(id: string): Entregavel | undefined {
  return ENTREGAVEIS.find((e) => e.id === id);
}

export function temConteudo(entregavel: Entregavel): boolean {
  return Boolean(entregavel.pagina || entregavel.componente);
}
