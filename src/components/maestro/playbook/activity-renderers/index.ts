// Registry mapping activity_key → custom react-pdf renderer for the
// Playbook's "Sua resposta" section. Unregistered keys fall back to the
// generic SubmissionContent walker in PlaybookPdf.tsx.

import type { ComponentType } from 'react';
import { MissionRenderer } from './mission';
import { VisionRenderer } from './vision';
import { ValuesRenderer } from './values';
import { GoldenCircleRenderer } from './golden-circle';
import { PosicionamentoRenderer } from './posicionamento';
import { BrandStoryRenderer } from './brand-story';
import { ICPRenderer } from './icp';
import { SwotRenderer } from './swot';
import { MapaObjecoesRenderer } from './mapa-objecoes';
import { EisenhowerRenderer } from './eisenhower';
import { CincoFormasRenderer } from './cinco-formas';
import { JornadaClienteRenderer } from './jornada-cliente';
import { OrganogramaRenderer } from './organograma';
import { DashboardMktRenderer } from './dashboard-mkt';
import { IscaDigitalRenderer } from './isca-digital';
import { ScriptVendasRenderer } from './script-vendas';
import { TouchpointsRenderer } from './touchpoints';
import { TomDeVozRenderer } from './tom-de-voz';
import { PersonalidadeRenderer } from './personalidade';
import { BrandingAudit10DRenderer } from './branding-audit-10d';
import { IcebergMappingRenderer } from './iceberg-mapping';
import { ImpactoBrandingRenderer } from './impacto-branding';
import { AtritoJornadaRenderer } from './atrito-jornada';
import { OfertaIrresistivelRenderer } from './oferta-irresistivel';
import { CanaisMidiaRenderer } from './canais-midia';
import { EmailNutricaoRenderer } from './email-nutricao';
import { MapaConscienciaRenderer } from './mapa-consciencia';
import { ReguaPosVendaRenderer } from './regua-pos-venda';
import { PromptInicialRenderer } from './prompt-inicial';
import { CalendarioConteudoRenderer } from './calendario-conteudo';
import { PerfilPessoalRenderer } from './perfil-pessoal';
import { ZmotRenderer } from './zmot';
import { DiagnosticoEmpresarioRenderer } from './diagnostico-empresario';
import { IaAnunciosRenderer } from './ia-anuncios';
import { StackMarketingRenderer } from './stack-marketing';
import { ProximaContratacaoRenderer } from './proxima-contratacao';
import { TimeComercialRenderer } from './time-comercial';
import { StackTecnologiaRenderer } from './stack-tecnologia';
import { MqlSqlSlaRenderer } from './mql-sql-sla';
import { PlaybookDiagnosticoRenderer } from './playbook-diagnostico';

// Each renderer takes the `output` value verbatim from the saved
// submission. Casts are unsafe-by-design — output shapes are validated by
// the activity's edge function at submission time, and renderers are
// resilient to missing/optional fields.
type AnyRenderer = ComponentType<{ output: never }>;

export const activityRenderers: Record<string, AnyRenderer> = {
  // Batch 1
  'bloco-3-missao': MissionRenderer as AnyRenderer,
  'bloco-3-visao': VisionRenderer as AnyRenderer,
  'bloco-3-valores': ValuesRenderer as AnyRenderer,
  'bloco-3-golden-circle': GoldenCircleRenderer as AnyRenderer,
  'bloco-4-posicionamento': PosicionamentoRenderer as AnyRenderer,
  'bloco-5-brand-story': BrandStoryRenderer as AnyRenderer,
  'vendas-bloco-3-icp': ICPRenderer as AnyRenderer,
  'mkt-bloco-3-swot': SwotRenderer as AnyRenderer,
  'vendas-bloco-6-mapa-objecoes': MapaObjecoesRenderer as AnyRenderer,
  'vendas-bloco-5-eisenhower': EisenhowerRenderer as AnyRenderer,

  // Batch 2
  'bloco-4-cinco-formas': CincoFormasRenderer as AnyRenderer,
  'bloco-5-tom-de-voz': TomDeVozRenderer as AnyRenderer,
  'bloco-6-touchpoints': TouchpointsRenderer as AnyRenderer,
  'bloco-6-jornada-cliente': JornadaClienteRenderer as AnyRenderer,
  'mkt-bloco-5-isca-digital': IscaDigitalRenderer as AnyRenderer,
  'mkt-bloco-7-dashboard': DashboardMktRenderer as AnyRenderer,
  'vendas-bloco-1-organograma': OrganogramaRenderer as AnyRenderer,
  'vendas-bloco-3-script-vendas': ScriptVendasRenderer as AnyRenderer,

  // Batch 3
  'bloco-2-audit-10-dimensoes': BrandingAudit10DRenderer as AnyRenderer,
  'bloco-2-iceberg-mapping': IcebergMappingRenderer as AnyRenderer,
  'bloco-5-personalidade': PersonalidadeRenderer as AnyRenderer,
  'bloco-9-impacto-branding': ImpactoBrandingRenderer as AnyRenderer,
  'mkt-bloco-2-atrito-jornada': AtritoJornadaRenderer as AnyRenderer,
  'mkt-bloco-4-canais-midia': CanaisMidiaRenderer as AnyRenderer,
  'mkt-bloco-5-oferta-irresistivel': OfertaIrresistivelRenderer as AnyRenderer,
  'mkt-bloco-5-email-nutricao': EmailNutricaoRenderer as AnyRenderer,
  'vendas-bloco-1-mapa-consciencia': MapaConscienciaRenderer as AnyRenderer,
  'vendas-bloco-10-regua-relacionamento': ReguaPosVendaRenderer as AnyRenderer,

  // Batch 4 — final 13
  'bloco-1-prompt-inicial': PromptInicialRenderer as AnyRenderer,
  'bloco-1-prompt-estruturado': PromptInicialRenderer as AnyRenderer, // same output shape
  'bloco-7-calendario-conteudo': CalendarioConteudoRenderer as AnyRenderer,
  'bloco-8-perfil-pessoal': PerfilPessoalRenderer as AnyRenderer,
  'bloco-8-zmot-reveal': ZmotRenderer as AnyRenderer,
  'mkt-bloco-1-diagnostico-empresario': DiagnosticoEmpresarioRenderer as AnyRenderer,
  'mkt-bloco-4-ia-anuncios': IaAnunciosRenderer as AnyRenderer,
  'mkt-bloco-5-stack-marketing': StackMarketingRenderer as AnyRenderer,
  'vendas-bloco-5-proxima-contratacao': ProximaContratacaoRenderer as AnyRenderer,
  'vendas-bloco-5-time-comercial': TimeComercialRenderer as AnyRenderer,
  'vendas-bloco-6-stack-tecnologia': StackTecnologiaRenderer as AnyRenderer,
  'vendas-bloco-9-mql-sql-sla': MqlSqlSlaRenderer as AnyRenderer,
  'vendas-bloco-9-playbook-diagnostico': PlaybookDiagnosticoRenderer as AnyRenderer,
};
