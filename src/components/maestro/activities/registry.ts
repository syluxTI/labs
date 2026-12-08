import type { ComponentType } from 'react';
import { PromptInicialActivity } from './PromptInicialActivity';
import { PromptEstruturadoActivity } from './PromptEstruturadoActivity';
import { BrandingAudit10DActivity } from './BrandingAudit10DActivity';
import { IcebergMappingActivity } from './IcebergMappingActivity';
import { MissionStatementActivity } from './MissionStatementActivity';
import { VisionStatementActivity } from './VisionStatementActivity';
import { ValuesActivity } from './ValuesActivity';
import { GoldenCircleActivity } from './GoldenCircleActivity';
import { PosicionamentoActivity } from './PosicionamentoActivity';
import { FiveFormsActivity } from './FiveFormsActivity';
import { BrandStoryActivity } from './BrandStoryActivity';
import { TomDeVozActivity } from './TomDeVozActivity';
import { PersonalidadeActivity } from './PersonalidadeActivity';
import { TouchpointsActivity } from './TouchpointsActivity';
import { JornadaClienteActivity } from './JornadaClienteActivity';
import { CalendarioConteudoActivity } from './CalendarioConteudoActivity';
import { ZmotActivity } from './ZmotActivity';
import { PerfilPessoalActivity } from './PerfilPessoalActivity';
import { ImpactoBrandingActivity } from './ImpactoBrandingActivity';
import { BrandBookActivity } from './BrandBookActivity';
import { DiagnosticoEmpresarioActivity } from './DiagnosticoEmpresarioActivity';
import { SwotMarketingActivity } from './SwotMarketingActivity';
import { IscaDigitalActivity } from './IscaDigitalActivity';
import { ICPActivity } from './ICPActivity';
import { ScriptVendasActivity } from './ScriptVendasActivity';
import { OrganogramaActivity } from './OrganogramaActivity';
import { MapaObjecoesActivity } from './MapaObjecoesActivity';
import { ReguaPosVendaActivity } from './ReguaPosVendaActivity';
import { PlaybookDiagnosticoActivity } from './PlaybookDiagnosticoActivity';
import { AtritoJornadaActivity } from './AtritoJornadaActivity';
import { OfertaIrresistivelActivity } from './OfertaIrresistivelActivity';
import { TimeComercialActivity } from './TimeComercialActivity';
import { ProximaContratacaoActivity } from './ProximaContratacaoActivity';
import { SlaMktVendasActivity } from './SlaMktVendasActivity';
import { RadarGargalosActivity } from './RadarGargalosActivity';
import { BlueprintAutomacaoActivity } from './BlueprintAutomacaoActivity';
import { RaioXPipelineActivity } from './RaioXPipelineActivity';
import { GovernancaIaActivity } from './GovernancaIaActivity';
import { MaturidadeIaActivity } from './MaturidadeIaActivity';
import { MapaConscienciaActivity } from './MapaConscienciaActivity';
import { EisenhowerActivity } from './EisenhowerActivity';
import { VendedorIdealActivity } from './VendedorIdealActivity';
import { MqlSqlSlaActivity } from './MqlSqlSlaActivity';
import { StackTecnologiaActivity } from './StackTecnologiaActivity';
import { CanaisMidiaActivity } from './CanaisMidiaActivity';
import { IaAnunciosActivity } from './IaAnunciosActivity';
import { StackMarketingActivity } from './StackMarketingActivity';
import { EmailNutricaoActivity } from './EmailNutricaoActivity';
import { DashboardMktActivity } from './DashboardMktActivity';
import { TuringEventActivity } from './TuringEventActivity';
import { ReguaCadenciaActivity } from './ReguaCadenciaActivity';
import { CacLtvActivity } from './CacLtvActivity';
import { ChurnRetencaoActivity } from './ChurnRetencaoActivity';
import { PersonaActivity } from './PersonaActivity';

/**
 * Registry mapping activity_key → React component. Keeps ContentRenderer
 * agnostic; adding a new Turbo activity means adding one entry here plus
 * `{ type: 'activity', activity_key }` in the course data.
 */
export const activityRegistry: Record<string, ComponentType> = {
  'bloco-1-prompt-inicial': PromptInicialActivity,
  'bloco-1-prompt-estruturado': PromptEstruturadoActivity,
  'bloco-2-audit-10-dimensoes': BrandingAudit10DActivity,
  'bloco-2-iceberg-mapping': IcebergMappingActivity,
  'bloco-3-missao': MissionStatementActivity,
  'bloco-3-visao': VisionStatementActivity,
  'bloco-3-valores': ValuesActivity,
  'bloco-3-golden-circle': GoldenCircleActivity,
  'bloco-4-posicionamento': PosicionamentoActivity,
  'bloco-4-cinco-formas': FiveFormsActivity,
  'bloco-5-brand-story': BrandStoryActivity,
  'bloco-5-tom-de-voz': TomDeVozActivity,
  'bloco-5-personalidade': PersonalidadeActivity,
  'bloco-6-touchpoints': TouchpointsActivity,
  'bloco-6-jornada-cliente': JornadaClienteActivity,
  'bloco-7-calendario-conteudo': CalendarioConteudoActivity,
  'bloco-8-zmot-reveal': ZmotActivity,
  'bloco-8-perfil-pessoal': PerfilPessoalActivity,
  'bloco-9-impacto-branding': ImpactoBrandingActivity,
  'bloco-10-brand-book': BrandBookActivity,
  'mkt-bloco-1-diagnostico-empresario': DiagnosticoEmpresarioActivity,
  'mkt-bloco-3-swot': SwotMarketingActivity,
  'mkt-bloco-5-isca-digital': IscaDigitalActivity,
  'vendas-bloco-3-icp': ICPActivity,
  'vendas-bloco-3-script-vendas': ScriptVendasActivity,
  'vendas-bloco-1-organograma': OrganogramaActivity,
  'vendas-bloco-6-mapa-objecoes': MapaObjecoesActivity,
  'vendas-bloco-8-regua-pos-venda': ReguaPosVendaActivity,
  'vendas-bloco-9-playbook-diagnostico': PlaybookDiagnosticoActivity,
  'mkt-bloco-2-atrito-jornada': AtritoJornadaActivity,
  'mkt-bloco-5-oferta-irresistivel': OfertaIrresistivelActivity,
  'vendas-bloco-5-time-comercial': TimeComercialActivity,
  'vendas-bloco-5-proxima-contratacao': ProximaContratacaoActivity,
  'vendas-bloco-7-sla-mkt-vendas': SlaMktVendasActivity,
  'ia-bloco-2-radar-gargalos': RadarGargalosActivity,
  'ia-bloco-3-blueprint-automacao': BlueprintAutomacaoActivity,
  'ia-bloco-5-raio-x-pipeline': RaioXPipelineActivity,
  'ia-bloco-7-governanca-ia': GovernancaIaActivity,
  'ia-bloco-7-maturidade-ia': MaturidadeIaActivity,
  'vendas-bloco-1-mapa-consciencia': MapaConscienciaActivity,
  'vendas-bloco-5-eisenhower': EisenhowerActivity,
  'vendas-bloco-5-vendedor-ideal': VendedorIdealActivity,
  'vendas-bloco-9-mql-sql-sla': MqlSqlSlaActivity,
  'vendas-bloco-6-stack-tecnologia': StackTecnologiaActivity,
  'mkt-bloco-4-canais-midia': CanaisMidiaActivity,
  'mkt-bloco-4-ia-anuncios': IaAnunciosActivity,
  'mkt-bloco-5-stack-marketing': StackMarketingActivity,
  'mkt-bloco-5-email-nutricao': EmailNutricaoActivity,
  'mkt-bloco-7-dashboard': DashboardMktActivity,
  'turing-event-chat': TuringEventActivity,
  'vendas-bloco-10-regua-relacionamento': ReguaCadenciaActivity,
  'mkt-bloco-8-cac-ltv': CacLtvActivity,
  'mkt-bloco-8-churn-retencao': ChurnRetencaoActivity,
  'mkt-bloco-8-persona': PersonaActivity,
};

export function getActivityComponent(key: string): ComponentType | null {
  return activityRegistry[key] ?? null;
}
