import { supabase } from '@/integrations/supabase/client';

// Timestamps do funil Vanguard vivem em vanguard.company_data (BRL-317, mesma
// regra do BRL-295: dado do funil de um produto fica no schema do produto).
// Upsert porque a linha pode não existir ainda (ela nasce no typeform
// /perfil-empresa ou no backfill — empresas antigas sem dores não têm linha).
export interface VanguardCompanyDataPatch {
  onboarding_completed_at?: string | null;
  diagnostic_completed_at?: string | null;
  devolutiva_completed_at?: string | null;
  main_pain_points?: string | null;
  vanguard_expectations?: string | null;
}

export async function upsertVanguardCompanyData(
  companyId: string,
  patch: VanguardCompanyDataPatch,
): Promise<void> {
  const { error } = await supabase
    .schema('vanguard')
    .from('company_data' as never)
    .upsert({ company_id: companyId, ...patch } as never, { onConflict: 'company_id' });
  if (error) throw error;
}
