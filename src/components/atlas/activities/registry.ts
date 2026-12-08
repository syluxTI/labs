import type { ComponentType } from 'react';
import { EssenciaisPromptInicialActivity } from './EssenciaisPromptInicialActivity';
import { EssenciaisPromptEstruturadoActivity } from './EssenciaisPromptEstruturadoActivity';
import { RaioX9DActivity } from './RaioX9DActivity';
import { SwotAreaCriticaActivity } from './SwotAreaCriticaActivity';
import { MatrizMaturidadeActivity } from './MatrizMaturidadeActivity';
import { FaseEmpresaActivity } from './FaseEmpresaActivity';
import { MatrizDelegacaoActivity } from './MatrizDelegacaoActivity';
import { SindromeActivity } from './SindromeActivity';

// Atlas Day 4 ("Marketing e Vendas") embeds the existing Maestro activity
// components verbatim — the same Mission/Vision/Posicionamento/etc. forms
// the user fills out inside Maestro. They submit to maestro.activity_submissions
// today; if a paid Maestro user fills one inside Atlas the submission appears
// in their normal Maestro view. Tracked as a known trade-off for now.
import { IcebergMappingActivity } from '@/components/maestro/activities/IcebergMappingActivity';
import { GoldenCircleActivity } from '@/components/maestro/activities/GoldenCircleActivity';
import { MissionStatementActivity } from '@/components/maestro/activities/MissionStatementActivity';
import { VisionStatementActivity } from '@/components/maestro/activities/VisionStatementActivity';
import { ValuesActivity } from '@/components/maestro/activities/ValuesActivity';
import { PosicionamentoActivity } from '@/components/maestro/activities/PosicionamentoActivity';
import { FiveFormsActivity } from '@/components/maestro/activities/FiveFormsActivity';
import { BrandStoryActivity } from '@/components/maestro/activities/BrandStoryActivity';
import { TouchpointsActivity } from '@/components/maestro/activities/TouchpointsActivity';
import { JornadaClienteActivity } from '@/components/maestro/activities/JornadaClienteActivity';
import { CalendarioConteudoActivity } from '@/components/maestro/activities/CalendarioConteudoActivity';
import { ICPActivity } from '@/components/maestro/activities/ICPActivity';
import { CacLtvActivity } from '@/components/maestro/activities/CacLtvActivity';
import { ChurnRetencaoActivity } from '@/components/maestro/activities/ChurnRetencaoActivity';
import { PersonaActivity } from '@/components/maestro/activities/PersonaActivity';
// Atlas Day 2 — Módulo 7 (Sistema Comercial) embeds these Maestro sales activities.
import { MapaConscienciaActivity } from '@/components/maestro/activities/MapaConscienciaActivity';
import { OrganogramaActivity } from '@/components/maestro/activities/OrganogramaActivity';
import { StackTecnologiaActivity } from '@/components/maestro/activities/StackTecnologiaActivity';
import { MapaObjecoesActivity } from '@/components/maestro/activities/MapaObjecoesActivity';
import { SlaMktVendasActivity } from '@/components/maestro/activities/SlaMktVendasActivity';

// activity_key → custom component map. AtlasActivity consults this before
// falling back to the generic kind-based switch. Add entries here when a
// new activity needs a bespoke UI (e.g. scored prompts, multi-step quizzes).

export const ATLAS_CUSTOM_ACTIVITIES: Record<string, ComponentType> = {
  'bloco-1-prompt-inicial': EssenciaisPromptInicialActivity,
  'bloco-1-prompt-estruturado': EssenciaisPromptEstruturadoActivity,
  'd1-b1-matriz-delegacao': MatrizDelegacaoActivity,
  'd1-b2-fase-empresa': FaseEmpresaActivity,
  'd1-b2-raio-x-360': RaioX9DActivity,
  'd1-b2-swot-area-critica': SwotAreaCriticaActivity,
  // Paridade com o Pulso: era d1-b5-matriz-maturidade (bloco Liderança renumerado 5→4).
  'd1-b4-matriz-maturidade': MatrizMaturidadeActivity,
  'd3-b3-sindrome': SindromeActivity,

  // Atlas Day 4 — Marketing e Vendas (embedded Maestro activities).
  'bloco-2-iceberg-mapping': IcebergMappingActivity,
  'bloco-3-golden-circle': GoldenCircleActivity,
  'bloco-3-missao': MissionStatementActivity,
  'bloco-3-visao': VisionStatementActivity,
  'bloco-3-valores': ValuesActivity,
  'bloco-4-posicionamento': PosicionamentoActivity,
  'bloco-4-cinco-formas': FiveFormsActivity,
  'bloco-5-brand-story': BrandStoryActivity,
  'bloco-6-touchpoints': TouchpointsActivity,
  'bloco-6-jornada-cliente': JornadaClienteActivity,
  'bloco-7-calendario-conteudo': CalendarioConteudoActivity,
  'vendas-bloco-3-icp': ICPActivity,
  'mkt-bloco-8-cac-ltv': CacLtvActivity,
  'mkt-bloco-8-churn-retencao': ChurnRetencaoActivity,
  'mkt-bloco-8-persona': PersonaActivity,
  'vendas-bloco-1-mapa-consciencia': MapaConscienciaActivity,
  'vendas-bloco-1-organograma': OrganogramaActivity,
  'vendas-bloco-6-stack-tecnologia': StackTecnologiaActivity,
  'vendas-bloco-6-mapa-objecoes': MapaObjecoesActivity,
  'vendas-bloco-7-sla-mkt-vendas': SlaMktVendasActivity,
};
