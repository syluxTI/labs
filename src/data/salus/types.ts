// Pulso content shape is identical to Maestro — re-export so the same editorial
// components (BlocoHero, BlocoNavCards, ContentRenderer, ReadingProgress) render
// Pulso pages without any duplication.
export type {
  ContentBlock,
  ProgramBlock,
  ProgramDay,
  ModuleSummary,
  CategoryCard,
  FeatureCard,
  FeatureCardTrack,
  FeatureCardAttribute,
} from '@/data/maestro/types';
