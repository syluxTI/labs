import { createContext, useContext, useState, ReactNode } from "react";

export type OnboardingStatus = "pending" | "scheduled" | "awaiting" | "completed";
export type SimulationMode = "entrada" | "dia_a_dia";
export type ObjetivoStatus = "nao_iniciado" | "em_andamento" | "concluido";
export type Trimestre = "Q1" | "Q2" | "Q3" | "Q4";

export interface HistoricoKR {
  data: string;
  valor: number;
}

export interface KeyResult {
  id: string;
  nome: string;
  unidade: string;
  metaInicial: number;
  metaFinal: number;
  valorAtual: number;
  historico: HistoricoKR[];
}

export interface Acao {
  id: string;
  titulo: string;
  responsavel: "Cliente" | "Consultor" | "Equipe";
  prazo: string;
  concluida: boolean;
  dataConclusao: string | null;
}

export interface Nota {
  data: string;
  texto: string;
}

export interface Objetivo {
  id: string;
  titulo: string;
  descricao: string;
  pilarVinculado: string;
  trimestre: Trimestre;
  status: ObjetivoStatus;
  keyResults: KeyResult[];
  acoes: Acao[];
  trilhaVinculada: string;
  consultoriaVinculada: string | null;
  notas: Nota[];
}

export interface IndicadorMensal {
  mes: string;
  faturamento: number;
  nps: number;
  clientes: number;
}

export interface Planejamento {
  dataCriacao: string;
  dataConsultoria: string;
  objetivos: Objetivo[];
  indicadoresMensais: IndicadorMensal[];
}

// Estado de diagnóstico em andamento
export interface DiagnosticoEmAndamento {
  pilarId: string;
  blocoIndex: number;
  perguntaIndex: number;
  respostas: Record<string, any>;
  ultimaAtualizacao: string;
}

interface ClientState {
  clientName: string;
  onboardingStatus: OnboardingStatus;
  scheduledDate: string | null;
  diagnosticoProgress: Record<string, number>;
  diagnosticoEmAndamento: DiagnosticoEmAndamento | null;
  currentStep: number;
  simulationMode: SimulationMode;
  planejamento: Planejamento;
}

interface ClientContextType {
  state: ClientState;
  setOnboardingStatus: (status: OnboardingStatus) => void;
  setScheduledDate: (date: string) => void;
  updateDiagnosticoProgress: (pilar: string, progress: number) => void;
  saveDiagnosticoPosition: (pilarId: string, blocoIndex: number, perguntaIndex: number, respostas: Record<string, any>) => void;
  clearDiagnosticoEmAndamento: () => void;
  simulateOnboardingComplete: () => void;
  setSimulationMode: (mode: SimulationMode) => void;
  resetState: () => void;
  // Planejamento actions
  toggleAcao: (objetivoId: string, acaoId: string) => void;
  updateKeyResultValue: (objetivoId: string, krId: string, valor: number) => void;
  addNota: (objetivoId: string, texto: string) => void;
  updateIndicadores: (mes: string, indicadores: Partial<IndicadorMensal>) => void;
}

// Dados mockados para modo Entrada (zerado) - Caso Real Tech Distribuidora
// Objetivos derivados do Pareto de Impacto (gargalo = Processos)
const planejamentoEntrada: Planejamento = {
  dataCriacao: "15/01/2026",
  dataConsultoria: "20/01/2026",
  objetivos: [
    {
      id: "obj-1",
      titulo: "Estruturar e documentar processos operacionais críticos",
      descricao: "Gargalo Principal: A área de Processos apresenta menor maturidade (38%) e alto impacto no negócio. Prioridade máxima.",
      pilarVinculado: "processos",
      trimestre: "Q1",
      status: "nao_iniciado",
      keyResults: [
        {
          id: "kr-1-1",
          nome: "Processos críticos mapeados e documentados",
          unidade: "processos",
          metaInicial: 0,
          metaFinal: 8,
          valorAtual: 0,
          historico: [],
        },
        {
          id: "kr-1-2",
          nome: "Redução de retrabalho operacional",
          unidade: "%",
          metaInicial: 0,
          metaFinal: 40,
          valorAtual: 0,
          historico: [],
        },
        {
          id: "kr-1-3",
          nome: "POPs validados e em uso pela equipe",
          unidade: "POPs",
          metaInicial: 0,
          metaFinal: 6,
          valorAtual: 0,
          historico: [],
        },
      ],
      acoes: [
        { id: "ac-1-1", titulo: "Identificar os 8 processos mais críticos com a equipe", responsavel: "Cliente", prazo: "Fev 2026", concluida: false, dataConclusao: null },
        { id: "ac-1-2", titulo: "Mapear fluxograma de cada processo crítico", responsavel: "Equipe", prazo: "Fev 2026", concluida: false, dataConclusao: null },
        { id: "ac-1-3", titulo: "Criar POPs para os processos mapeados", responsavel: "Consultor", prazo: "Mar 2026", concluida: false, dataConclusao: null },
        { id: "ac-1-4", titulo: "Validar POPs com stakeholders", responsavel: "Cliente", prazo: "Mar 2026", concluida: false, dataConclusao: null },
        { id: "ac-1-5", titulo: "Treinar equipe nos novos procedimentos", responsavel: "Equipe", prazo: "Abr 2026", concluida: false, dataConclusao: null },
        { id: "ac-1-6", titulo: "Implantar checklist de execução padrão", responsavel: "Cliente", prazo: "Abr 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Excelência Operacional",
      consultoriaVinculada: "Consultoria #3 - Processos",
      notas: [],
    },
    {
      id: "obj-2",
      titulo: "Tornar a operação comercial previsível e escalável",
      descricao: "Vendas é o segundo gargalo com 54% e impacto alto. Estruturar funil e playbook.",
      pilarVinculado: "vendas",
      trimestre: "Q2",
      status: "nao_iniciado",
      keyResults: [
        {
          id: "kr-2-1",
          nome: "Previsibilidade de faturamento",
          unidade: "%",
          metaInicial: 50,
          metaFinal: 90,
          valorAtual: 50,
          historico: [],
        },
        {
          id: "kr-2-2",
          nome: "CAC (Custo de Aquisição de Cliente)",
          unidade: "R$",
          metaInicial: 1200,
          metaFinal: 800,
          valorAtual: 1200,
          historico: [],
        },
        {
          id: "kr-2-3",
          nome: "Playbook comercial documentado e em uso",
          unidade: "versão",
          metaInicial: 0,
          metaFinal: 1,
          valorAtual: 0,
          historico: [],
        },
      ],
      acoes: [
        { id: "ac-2-1", titulo: "Mapear funil de vendas atual", responsavel: "Cliente", prazo: "Abr 2026", concluida: false, dataConclusao: null },
        { id: "ac-2-2", titulo: "Definir métricas e conversões por etapa", responsavel: "Consultor", prazo: "Abr 2026", concluida: false, dataConclusao: null },
        { id: "ac-2-3", titulo: "Criar playbook comercial v1", responsavel: "Equipe", prazo: "Mai 2026", concluida: false, dataConclusao: null },
        { id: "ac-2-4", titulo: "Implementar CRM com pipeline estruturado", responsavel: "Cliente", prazo: "Jun 2026", concluida: false, dataConclusao: null },
        { id: "ac-2-5", titulo: "Treinar equipe comercial no playbook", responsavel: "Consultor", prazo: "Jun 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Vendas e Receita",
      consultoriaVinculada: "Consultoria #4 - Vendas",
      notas: [],
    },
    {
      id: "obj-3",
      titulo: "Desenvolver cultura e engajamento de equipe",
      descricao: "Pessoas apresenta 55% com materiais pendentes. Foco em rituais e estrutura.",
      pilarVinculado: "pessoas",
      trimestre: "Q3",
      status: "nao_iniciado",
      keyResults: [
        {
          id: "kr-3-1",
          nome: "eNPS (Employee NPS)",
          unidade: "pontos",
          metaInicial: 25,
          metaFinal: 60,
          valorAtual: 25,
          historico: [],
        },
        {
          id: "kr-3-2",
          nome: "Turnover voluntário",
          unidade: "%",
          metaInicial: 18,
          metaFinal: 10,
          valorAtual: 18,
          historico: [],
        },
        {
          id: "kr-3-3",
          nome: "Colaboradores com PDI ativo",
          unidade: "%",
          metaInicial: 0,
          metaFinal: 80,
          valorAtual: 0,
          historico: [],
        },
      ],
      acoes: [
        { id: "ac-3-1", titulo: "Aplicar pesquisa de clima organizacional", responsavel: "Cliente", prazo: "Jul 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-2", titulo: "Analisar resultados e priorizar ações", responsavel: "Consultor", prazo: "Jul 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-3", titulo: "Implementar 1:1s quinzenais entre líderes e liderados", responsavel: "Cliente", prazo: "Ago 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-4", titulo: "Criar ritual de reconhecimento mensal", responsavel: "Equipe", prazo: "Ago 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-5", titulo: "Estruturar PDIs para lideranças", responsavel: "Consultor", prazo: "Set 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Gestão de Pessoas",
      consultoriaVinculada: "Consultoria #5 - Pessoas",
      notas: [],
    },
    {
      id: "obj-4",
      titulo: "Aumentar receita recorrente em 30%",
      descricao: "Meta financeira anual baseada na estruturação das áreas anteriores.",
      pilarVinculado: "financeiro",
      trimestre: "Q4",
      status: "nao_iniciado",
      keyResults: [
        {
          id: "kr-4-1",
          nome: "Faturamento mensal",
          unidade: "R$",
          metaInicial: 210000,
          metaFinal: 270000,
          valorAtual: 210000,
          historico: [],
        },
        {
          id: "kr-4-2",
          nome: "Margem de contribuição",
          unidade: "%",
          metaInicial: 25,
          metaFinal: 32,
          valorAtual: 25,
          historico: [],
        },
        {
          id: "kr-4-3",
          nome: "Churn mensal",
          unidade: "%",
          metaInicial: 5,
          metaFinal: 2.5,
          valorAtual: 5,
          historico: [],
        },
      ],
      acoes: [
        { id: "ac-4-1", titulo: "Revisar estrutura de precificação", responsavel: "Consultor", prazo: "Out 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-2", titulo: "Criar programa de upsell para base atual", responsavel: "Cliente", prazo: "Out 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-3", titulo: "Implementar programa de indicação de clientes", responsavel: "Equipe", prazo: "Nov 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-4", titulo: "Criar fluxo de retenção para clientes em risco", responsavel: "Cliente", prazo: "Nov 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-5", titulo: "Lançar pacote premium com serviços agregados", responsavel: "Cliente", prazo: "Dez 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Finanças e Crescimento",
      consultoriaVinculada: "Consultoria #6 - Financeiro",
      notas: [],
    },
  ],
  indicadoresMensais: [],
};

// Dados mockados para modo Dia a Dia (com progresso) - Tech Distribuidora em Julho/2026
const planejamentoDiaADia: Planejamento = {
  dataCriacao: "15/01/2026",
  dataConsultoria: "20/01/2026",
  objetivos: [
    {
      id: "obj-1",
      titulo: "Estruturar e documentar processos operacionais críticos",
      descricao: "Gargalo Principal: A área de Processos apresenta menor maturidade e alto impacto no negócio.",
      pilarVinculado: "processos",
      trimestre: "Q1",
      status: "concluido",
      keyResults: [
        {
          id: "kr-1-1",
          nome: "Processos críticos mapeados e documentados",
          unidade: "processos",
          metaInicial: 0,
          metaFinal: 8,
          valorAtual: 8,
          historico: [
            { data: "28/02/2026", valor: 3 },
            { data: "31/03/2026", valor: 6 },
            { data: "15/04/2026", valor: 8 },
          ],
        },
        {
          id: "kr-1-2",
          nome: "Redução de retrabalho operacional",
          unidade: "%",
          metaInicial: 0,
          metaFinal: 40,
          valorAtual: 42,
          historico: [
            { data: "31/03/2026", valor: 15 },
            { data: "30/04/2026", valor: 28 },
            { data: "30/06/2026", valor: 42 },
          ],
        },
        {
          id: "kr-1-3",
          nome: "POPs validados e em uso pela equipe",
          unidade: "POPs",
          metaInicial: 0,
          metaFinal: 6,
          valorAtual: 6,
          historico: [
            { data: "31/03/2026", valor: 2 },
            { data: "30/04/2026", valor: 4 },
            { data: "15/05/2026", valor: 6 },
          ],
        },
      ],
      acoes: [
        { id: "ac-1-1", titulo: "Identificar os 8 processos mais críticos com a equipe", responsavel: "Cliente", prazo: "Fev 2026", concluida: true, dataConclusao: "10/02/2026" },
        { id: "ac-1-2", titulo: "Mapear fluxograma de cada processo crítico", responsavel: "Equipe", prazo: "Fev 2026", concluida: true, dataConclusao: "25/02/2026" },
        { id: "ac-1-3", titulo: "Criar POPs para os processos mapeados", responsavel: "Consultor", prazo: "Mar 2026", concluida: true, dataConclusao: "18/03/2026" },
        { id: "ac-1-4", titulo: "Validar POPs com stakeholders", responsavel: "Cliente", prazo: "Mar 2026", concluida: true, dataConclusao: "28/03/2026" },
        { id: "ac-1-5", titulo: "Treinar equipe nos novos procedimentos", responsavel: "Equipe", prazo: "Abr 2026", concluida: true, dataConclusao: "15/04/2026" },
        { id: "ac-1-6", titulo: "Implantar checklist de execução padrão", responsavel: "Cliente", prazo: "Abr 2026", concluida: true, dataConclusao: "28/04/2026" },
      ],
      trilhaVinculada: "Excelência Operacional",
      consultoriaVinculada: "Consultoria #3 - Processos",
      notas: [
        { data: "15/02/2026", texto: "Equipe engajada no mapeamento. Identificamos 8 processos críticos no fluxo de distribuição." },
        { data: "01/04/2026", texto: "POPs validados com sucesso. Redução de retrabalho já perceptível nos primeiros dias." },
        { data: "30/04/2026", texto: "Treinamento concluído. 100% da equipe capacitada nos novos procedimentos." },
      ],
    },
    {
      id: "obj-2",
      titulo: "Tornar a operação comercial previsível e escalável",
      descricao: "Vendas é o segundo gargalo. Estruturar funil e playbook comercial.",
      pilarVinculado: "vendas",
      trimestre: "Q2",
      status: "em_andamento",
      keyResults: [
        {
          id: "kr-2-1",
          nome: "Previsibilidade de faturamento",
          unidade: "%",
          metaInicial: 50,
          metaFinal: 90,
          valorAtual: 72,
          historico: [
            { data: "30/04/2026", valor: 58 },
            { data: "30/05/2026", valor: 65 },
            { data: "30/06/2026", valor: 72 },
          ],
        },
        {
          id: "kr-2-2",
          nome: "CAC (Custo de Aquisição de Cliente)",
          unidade: "R$",
          metaInicial: 1200,
          metaFinal: 800,
          valorAtual: 950,
          historico: [
            { data: "30/05/2026", valor: 1100 },
            { data: "30/06/2026", valor: 950 },
          ],
        },
        {
          id: "kr-2-3",
          nome: "Playbook comercial documentado e em uso",
          unidade: "versão",
          metaInicial: 0,
          metaFinal: 1,
          valorAtual: 1,
          historico: [
            { data: "20/05/2026", valor: 1 },
          ],
        },
      ],
      acoes: [
        { id: "ac-2-1", titulo: "Mapear funil de vendas atual", responsavel: "Cliente", prazo: "Abr 2026", concluida: true, dataConclusao: "12/04/2026" },
        { id: "ac-2-2", titulo: "Definir métricas e conversões por etapa", responsavel: "Consultor", prazo: "Abr 2026", concluida: true, dataConclusao: "25/04/2026" },
        { id: "ac-2-3", titulo: "Criar playbook comercial v1", responsavel: "Equipe", prazo: "Mai 2026", concluida: true, dataConclusao: "20/05/2026" },
        { id: "ac-2-4", titulo: "Implementar CRM com pipeline estruturado", responsavel: "Cliente", prazo: "Jun 2026", concluida: true, dataConclusao: "15/06/2026" },
        { id: "ac-2-5", titulo: "Treinar equipe comercial no playbook", responsavel: "Consultor", prazo: "Jun 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Vendas e Receita",
      consultoriaVinculada: "Consultoria #4 - Vendas",
      notas: [
        { data: "15/04/2026", texto: "Funil atual tinha 6 etapas, simplificamos para 4. Conversão de proposta→fechamento era de 18%." },
        { data: "20/05/2026", texto: "Playbook v1 pronto. Inclui scripts de prospecção, qualificação e fechamento." },
        { data: "20/06/2026", texto: "CRM implantado (Pipedrive). Pipeline configurado com automações básicas." },
      ],
    },
    {
      id: "obj-3",
      titulo: "Desenvolver cultura e engajamento de equipe",
      descricao: "Pessoas apresenta 55% com materiais pendentes. Foco em rituais e estrutura.",
      pilarVinculado: "pessoas",
      trimestre: "Q3",
      status: "nao_iniciado",
      keyResults: [
        {
          id: "kr-3-1",
          nome: "eNPS (Employee NPS)",
          unidade: "pontos",
          metaInicial: 25,
          metaFinal: 60,
          valorAtual: 25,
          historico: [],
        },
        {
          id: "kr-3-2",
          nome: "Turnover voluntário",
          unidade: "%",
          metaInicial: 18,
          metaFinal: 10,
          valorAtual: 16,
          historico: [
            { data: "30/06/2026", valor: 16 },
          ],
        },
        {
          id: "kr-3-3",
          nome: "Colaboradores com PDI ativo",
          unidade: "%",
          metaInicial: 0,
          metaFinal: 80,
          valorAtual: 0,
          historico: [],
        },
      ],
      acoes: [
        { id: "ac-3-1", titulo: "Aplicar pesquisa de clima organizacional", responsavel: "Cliente", prazo: "Jul 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-2", titulo: "Analisar resultados e priorizar ações", responsavel: "Consultor", prazo: "Jul 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-3", titulo: "Implementar 1:1s quinzenais entre líderes e liderados", responsavel: "Cliente", prazo: "Ago 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-4", titulo: "Criar ritual de reconhecimento mensal", responsavel: "Equipe", prazo: "Ago 2026", concluida: false, dataConclusao: null },
        { id: "ac-3-5", titulo: "Estruturar PDIs para lideranças", responsavel: "Consultor", prazo: "Set 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Gestão de Pessoas",
      consultoriaVinculada: "Consultoria #5 - Pessoas",
      notas: [],
    },
    {
      id: "obj-4",
      titulo: "Aumentar receita recorrente em 30%",
      descricao: "Meta financeira anual baseada na estruturação das áreas anteriores.",
      pilarVinculado: "financeiro",
      trimestre: "Q4",
      status: "nao_iniciado",
      keyResults: [
        {
          id: "kr-4-1",
          nome: "Faturamento mensal",
          unidade: "R$",
          metaInicial: 210000,
          metaFinal: 270000,
          valorAtual: 228000,
          historico: [
            { data: "31/05/2026", valor: 218000 },
            { data: "30/06/2026", valor: 228000 },
          ],
        },
        {
          id: "kr-4-2",
          nome: "Margem de contribuição",
          unidade: "%",
          metaInicial: 25,
          metaFinal: 32,
          valorAtual: 27,
          historico: [
            { data: "30/06/2026", valor: 27 },
          ],
        },
        {
          id: "kr-4-3",
          nome: "Churn mensal",
          unidade: "%",
          metaInicial: 5,
          metaFinal: 2.5,
          valorAtual: 4.2,
          historico: [
            { data: "30/06/2026", valor: 4.2 },
          ],
        },
      ],
      acoes: [
        { id: "ac-4-1", titulo: "Revisar estrutura de precificação", responsavel: "Consultor", prazo: "Out 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-2", titulo: "Criar programa de upsell para base atual", responsavel: "Cliente", prazo: "Out 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-3", titulo: "Implementar programa de indicação de clientes", responsavel: "Equipe", prazo: "Nov 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-4", titulo: "Criar fluxo de retenção para clientes em risco", responsavel: "Cliente", prazo: "Nov 2026", concluida: false, dataConclusao: null },
        { id: "ac-4-5", titulo: "Lançar pacote premium com serviços agregados", responsavel: "Cliente", prazo: "Dez 2026", concluida: false, dataConclusao: null },
      ],
      trilhaVinculada: "Finanças e Crescimento",
      consultoriaVinculada: "Consultoria #6 - Financeiro",
      notas: [],
    },
  ],
  indicadoresMensais: [
    { mes: "Jan 2026", faturamento: 210000, nps: 42, clientes: 84 },
    { mes: "Fev 2026", faturamento: 212000, nps: 45, clientes: 85 },
    { mes: "Mar 2026", faturamento: 215000, nps: 48, clientes: 86 },
    { mes: "Abr 2026", faturamento: 218000, nps: 50, clientes: 88 },
    { mes: "Mai 2026", faturamento: 222000, nps: 52, clientes: 90 },
    { mes: "Jun 2026", faturamento: 228000, nps: 55, clientes: 93 },
  ],
};

// Mapeamento de pilares para os diagnósticos reais (5 pilares Vanguard)
// pessoas, financeiro, vendas, processos, marketing

const initialEntradaState: ClientState = {
  clientName: "João Silva",
  onboardingStatus: "pending",
  scheduledDate: null,
  diagnosticoProgress: {
    compliance: 0,
    pessoas: 0,
    financeiro: 0,
    vendas: 0,
    processos: 0,
    marketing: 0,
  },
  diagnosticoEmAndamento: null,
  currentStep: 1,
  simulationMode: "entrada",
  planejamento: planejamentoEntrada,
};

const diaADiaState: ClientState = {
  clientName: "João Silva",
  onboardingStatus: "completed",
  scheduledDate: "10/01/2026",
  diagnosticoProgress: {
    compliance: 100,
    pessoas: 100,
    financeiro: 100,
    vendas: 100,
    processos: 100,
    marketing: 100,
  },
  diagnosticoEmAndamento: null,
  currentStep: 5,
  simulationMode: "dia_a_dia",
  planejamento: planejamentoDiaADia,
};

const ClientContext = createContext<ClientContextType | undefined>(undefined);

export function ClientProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ClientState>(initialEntradaState);

  const setOnboardingStatus = (status: OnboardingStatus) => {
    setState((prev) => {
      let newStep = 1;
      if (status === "completed") {
        const diagnosticoComplete = Object.values(prev.diagnosticoProgress).every(p => p === 100);
        newStep = diagnosticoComplete ? 3 : 2;
      }
      return {
        ...prev,
        onboardingStatus: status,
        currentStep: newStep,
      };
    });
  };

  const setScheduledDate = (date: string) => {
    setState((prev) => ({
      ...prev,
      scheduledDate: date,
      onboardingStatus: "scheduled",
    }));
  };

  const updateDiagnosticoProgress = (pilar: string, progress: number) => {
    setState((prev) => {
      const newProgress = {
        ...prev.diagnosticoProgress,
        [pilar]: progress,
      };
      const allComplete = Object.values(newProgress).every(p => p === 100);
      return {
        ...prev,
        diagnosticoProgress: newProgress,
        currentStep: allComplete ? 3 : prev.currentStep,
      };
    });
  };

  const saveDiagnosticoPosition = (pilarId: string, blocoIndex: number, perguntaIndex: number, respostas: Record<string, any>) => {
    setState((prev) => ({
      ...prev,
      diagnosticoEmAndamento: {
        pilarId,
        blocoIndex,
        perguntaIndex,
        respostas,
        ultimaAtualizacao: new Date().toLocaleDateString("pt-BR"),
      },
    }));
  };

  const clearDiagnosticoEmAndamento = () => {
    setState((prev) => ({
      ...prev,
      diagnosticoEmAndamento: null,
    }));
  };

  const simulateOnboardingComplete = () => {
    setState((prev) => ({
      ...prev,
      onboardingStatus: "completed",
      currentStep: 2,
    }));
  };

  const setSimulationMode = (mode: SimulationMode) => {
    if (mode === "entrada") {
      setState(initialEntradaState);
    } else {
      setState(diaADiaState);
    }
  };

  const resetState = () => {
    setState(initialEntradaState);
  };

  // Planejamento actions
  const toggleAcao = (objetivoId: string, acaoId: string) => {
    setState((prev) => ({
      ...prev,
      planejamento: {
        ...prev.planejamento,
        objetivos: prev.planejamento.objetivos.map((obj) =>
          obj.id === objetivoId
            ? {
                ...obj,
                acoes: obj.acoes.map((acao) =>
                  acao.id === acaoId
                    ? {
                        ...acao,
                        concluida: !acao.concluida,
                        dataConclusao: !acao.concluida
                          ? new Date().toLocaleDateString("pt-BR")
                          : null,
                      }
                    : acao
                ),
                status: calculateObjetivoStatus(obj, acaoId),
              }
            : obj
        ),
      },
    }));
  };

  const calculateObjetivoStatus = (obj: Objetivo, toggledAcaoId: string): ObjetivoStatus => {
    const updatedAcoes = obj.acoes.map((a) =>
      a.id === toggledAcaoId ? { ...a, concluida: !a.concluida } : a
    );
    const totalAcoes = updatedAcoes.length;
    const concluidas = updatedAcoes.filter((a) => a.concluida).length;
    
    if (concluidas === 0) return "nao_iniciado";
    if (concluidas === totalAcoes) return "concluido";
    return "em_andamento";
  };

  const updateKeyResultValue = (objetivoId: string, krId: string, valor: number) => {
    setState((prev) => ({
      ...prev,
      planejamento: {
        ...prev.planejamento,
        objetivos: prev.planejamento.objetivos.map((obj) =>
          obj.id === objetivoId
            ? {
                ...obj,
                keyResults: obj.keyResults.map((kr) =>
                  kr.id === krId
                    ? {
                        ...kr,
                        valorAtual: valor,
                        historico: [
                          ...kr.historico,
                          { data: new Date().toLocaleDateString("pt-BR"), valor },
                        ],
                      }
                    : kr
                ),
              }
            : obj
        ),
      },
    }));
  };

  const addNota = (objetivoId: string, texto: string) => {
    setState((prev) => ({
      ...prev,
      planejamento: {
        ...prev.planejamento,
        objetivos: prev.planejamento.objetivos.map((obj) =>
          obj.id === objetivoId
            ? {
                ...obj,
                notas: [
                  ...obj.notas,
                  { data: new Date().toLocaleDateString("pt-BR"), texto },
                ],
              }
            : obj
        ),
      },
    }));
  };

  const updateIndicadores = (mes: string, indicadores: Partial<IndicadorMensal>) => {
    setState((prev) => {
      const existingIndex = prev.planejamento.indicadoresMensais.findIndex(
        (i) => i.mes === mes
      );
      
      if (existingIndex >= 0) {
        const updated = [...prev.planejamento.indicadoresMensais];
        updated[existingIndex] = { ...updated[existingIndex], ...indicadores };
        return {
          ...prev,
          planejamento: { ...prev.planejamento, indicadoresMensais: updated },
        };
      } else {
        return {
          ...prev,
          planejamento: {
            ...prev.planejamento,
            indicadoresMensais: [
              ...prev.planejamento.indicadoresMensais,
              { mes, faturamento: 0, nps: 0, clientes: 0, ...indicadores },
            ],
          },
        };
      }
    });
  };

  return (
    <ClientContext.Provider
      value={{
        state,
        setOnboardingStatus,
        setScheduledDate,
        updateDiagnosticoProgress,
        saveDiagnosticoPosition,
        clearDiagnosticoEmAndamento,
        simulateOnboardingComplete,
        setSimulationMode,
        resetState,
        toggleAcao,
        updateKeyResultValue,
        addNota,
        updateIndicadores,
      }}
    >
      {children}
    </ClientContext.Provider>
  );
}

export function useClient() {
  const context = useContext(ClientContext);
  if (!context) {
    throw new Error("useClient must be used within a ClientProvider");
  }
  return context;
}
