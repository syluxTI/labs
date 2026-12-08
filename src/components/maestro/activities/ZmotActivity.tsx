import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Sparkles, Loader2, Search, Globe, MapPin, Linkedin, Earth,
  ArrowRight, Star, Phone, Building2, ChevronLeft,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuthContext } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { useSearchPlaces, type PlaceCandidate } from '@/hooks/maestro/useGoogleReviewsAnalysis';
import {
  useAnalysisById,
  useGenerateFeedback,
  useLatestCompletedAnalysisForHandle,
  useRunAnalysis,
  type AnalysisRow,
} from '@/hooks/maestro/useInstagramAnalysis';
import { InstagramSummary } from '@/components/maestro/instagram/InstagramSummary';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  ZmotInput,
  ZmotOutput,
  ZmotChannelAudit,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-8-zmot-reveal';

const CHANNEL_META: Record<ZmotChannelAudit['channel'], { label: string; Icon: typeof Globe; tone: string }> = {
  google_busca:  { label: 'Google — Busca',  Icon: Search,    tone: 'text-foreground' },
  google_maps:   { label: 'Google Maps',     Icon: MapPin,    tone: 'text-red-600 dark:text-red-300' },
  linkedin:      { label: 'LinkedIn',        Icon: Linkedin,  tone: 'text-sky-600 dark:text-sky-300' },
  website:       { label: 'Website',         Icon: Earth,     tone: 'text-indigo-600 dark:text-indigo-300' },
};

const STATUS_STYLES: Record<ZmotChannelAudit['status'], { label: string; tone: string }> = {
  forte:   { label: 'Forte',   tone: 'bg-emerald-100 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800' },
  medio:   { label: 'Médio',   tone: 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800' },
  fraco:   { label: 'Fraco',   tone: 'bg-destructive/10 text-destructive border-destructive/30' },
  ausente: { label: 'Ausente', tone: 'bg-muted/60 text-muted-foreground border-border' },
};

interface AttendeeProfileRow {
  company_name: string | null;
  website: string | null;
  instagram_enterprise: string | null;
  linkedin_company: string | null;
}

// BRL-223 Fase 2b: os dados de empresa saíram de maestro.business_profiles
// (quarentenada) e vivem em shared.companies — lida pela view public.companies
// via profiles.company_id, remapeando para as keys antigas usadas abaixo.
function useAttendeeProfile() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ['maestro-attendee-profile', user?.id],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<AttendeeProfileRow | null> => {
      const { data: person, error: personErr } = await supabase
        .from('profiles')
        .select('company_id')
        .eq('id', user!.id)
        .maybeSingle();
      if (personErr) return null;
      const companyId = (person as { company_id: string | null } | null)?.company_id ?? null;
      if (!companyId) return null;

      const { data: company, error: companyErr } = await supabase
        .from('companies')
        .select('name, website, instagram_handle, linkedin_handle' as '*')
        .eq('id', companyId)
        .maybeSingle();
      if (companyErr || !company) return null;
      const c = company as unknown as {
        name: string | null;
        website: string | null;
        instagram_handle: string | null;
        linkedin_handle: string | null;
      };
      return {
        company_name: c.name,
        website: c.website,
        instagram_enterprise: c.instagram_handle,
        linkedin_company: c.linkedin_handle,
      };
    },
  });
}

type Stage = 'form' | 'searching' | 'picking' | 'analyzing' | 'result';

export function ZmotActivity() {
  const profileQuery = useAttendeeProfile();
  const profile = profileQuery.data;

  // Form state — pre-filled from enrollment when present. Company name is
  // sourced exclusively from the enrollment row (no manual input).
  const companyName = profile?.company_name?.trim() ?? '';
  const [website, setWebsite] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [pickedPlace, setPickedPlace] = useState<PlaceCandidate | null>(null);
  // Some businesses don't have a Google Business Profile (small B2B, freelancers,
  // etc.). When the search returns no candidates — or when the user knows
  // upfront they have no Google presence — they can skip the Google step
  // entirely and proceed with website/instagram/linkedin only.
  const [skipGoogle, setSkipGoogle] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const search = useSearchPlaces();
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ZmotInput, ZmotOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-zmot', target: scoped.target },
  );

  // Instagram analysis. Always re-scrapes on submit (no cache for the API
  // call), but we look up the most recent completed row for the handle so a
  // re-opened activity still shows the previous result instead of an empty
  // section.
  const [igAnalysisId, setIgAnalysisId] = useState<string | null>(null);
  const igData = useAnalysisById(igAnalysisId);
  const runIgScrape = useRunAnalysis();
  const runIgFeedback = useGenerateFeedback();
  const igRunning = runIgScrape.isPending || runIgFeedback.isPending;

  const runInstagram = async (handle: string) => {
    try {
      const scrape = await runIgScrape.mutateAsync(handle);
      setIgAnalysisId(scrape.analysis_id);
      await runIgFeedback.mutateAsync(scrape.analysis_id);
    } catch (err) {
      // Non-fatal — the ZMOT result still renders, just without the IG section.
      console.error('Instagram analysis failed:', err);
    }
  };

  // Sync enrollment social URLs into form when they arrive. Company name
  // is read directly from `profile?.company_name` (not editable).
  useEffect(() => {
    if (!profile) return;
    if (profile.website && !website) setWebsite(profile.website);
    if (profile.instagram_enterprise && !instagramUrl) setInstagramUrl(profile.instagram_enterprise);
    if (profile.linkedin_company && !linkedinUrl) setLinkedinUrl(profile.linkedin_company);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // Fields that arrived pre-filled from enrollment shouldn't be re-asked.
  const hasEnrolledWebsite = !!profile?.website;
  const hasEnrolledInstagram = !!profile?.instagram_enterprise;
  const hasEnrolledLinkedIn = !!profile?.linkedin_company;

  // Stage derived from query/mutation state.
  const stage: Stage = useMemo(() => {
    if (showNew || !activity.latest) {
      if (activity.isSubmitting) return 'analyzing';
      if (search.isPending) return 'searching';
      if (search.data?.candidates && !pickedPlace && !skipGoogle) return 'picking';
      return 'form';
    }
    return 'result';
  }, [showNew, activity.latest, activity.isSubmitting, search.isPending, search.data, pickedPlace, skipGoogle]);

  const current = showNew ? null : activity.latest;
  const canSearch = companyName.trim().length >= 3;

  // Normalize the optional fields once so validation + downstream usage agree.
  const normalizedWebsite = website.trim();
  const normalizedInstagram = instagramUrl.replace(/^@/, '').trim();
  const normalizedLinkedin = linkedinUrl.trim();
  const hasAnyOptionalField = !!(normalizedWebsite || normalizedInstagram || normalizedLinkedin);
  // Either the user picked a Google place OR they explicitly opted out of
  // Google (no Business Profile available). The "at least one channel" rule
  // keeps holding via hasAnyOptionalField.
  const canAnalyze = (!!pickedPlace || skipGoogle) && canSearch && hasAnyOptionalField;

  // Default the rendered Instagram panel to the most recent saved analysis for
  // this handle so re-opening the activity shows the prior result.
  const latestIgForHandle = useLatestCompletedAnalysisForHandle(normalizedInstagram || null);
  useEffect(() => {
    if (latestIgForHandle.data?.id && !igAnalysisId) {
      setIgAnalysisId(latestIgForHandle.data.id);
    }
  }, [latestIgForHandle.data?.id, igAnalysisId]);

  const handleSearch = () => {
    if (!canSearch) return;
    setPickedPlace(null);
    search.reset();
    search.mutate(companyName.trim());
  };

  const handleAnalyze = async () => {
    if (!canAnalyze) return;
    // Kick off Instagram in parallel; failures are non-fatal so the ZMOT
    // result still renders.
    if (normalizedInstagram) void runInstagram(normalizedInstagram);
    try {
      await activity.submitAsync({
        nome_empresa: companyName,
        // When the user has no Google Business Profile, send empty Google
        // fields. The edge fn's prompt already handles "quando disponiveis"
        // and the AI marks google_busca/google_maps as 'ausente' in the audit.
        gmn_link: pickedPlace?.url ?? '',
        perfil_pessoal: '',
        website: normalizedWebsite || undefined,
        instagram_url: normalizedInstagram || undefined,
        linkedin_url: normalizedLinkedin || undefined,
        picked_place: pickedPlace
          ? {
              title: pickedPlace.title,
              address: pickedPlace.address,
              totalScore: pickedPlace.totalScore,
              reviewsCount: pickedPlace.reviewsCount,
              url: pickedPlace.url ?? '',
              categoryName: pickedPlace.categoryName,
              phone: pickedPlace.phone,
            }
          : null,
      });
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  const reset = () => {
    setShowNew(true);
    setPickedPlace(null);
    setSkipGoogle(false);
    search.reset();
  };

  if (activity.isLoading || profileQuery.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Search className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — ZMOT (Zero Moment of Truth)
        </p>
      </div>

      <div className="px-6 py-6 space-y-5">
        {(stage === 'form' || stage === 'searching') && (
          <FormStage
            companyName={companyName}
            website={website} setWebsite={setWebsite}
            instagramUrl={instagramUrl} setInstagramUrl={setInstagramUrl}
            linkedinUrl={linkedinUrl} setLinkedinUrl={setLinkedinUrl}
            hasEnrolledWebsite={hasEnrolledWebsite}
            hasEnrolledInstagram={hasEnrolledInstagram}
            hasEnrolledLinkedIn={hasEnrolledLinkedIn}
            canSearch={canSearch}
            isSearching={search.isPending}
            skipGoogle={skipGoogle}
            onSearch={handleSearch}
            onSkipGoogle={() => setSkipGoogle(true)}
            error={search.error instanceof Error ? search.error.message : null}
          />
        )}

        {stage === 'picking' && search.data && (
          <PickStage
            companyName={companyName}
            candidates={search.data.candidates}
            onPick={setPickedPlace}
            onBack={() => { setPickedPlace(null); search.reset(); }}
            onSearchAgain={handleSearch}
            onSkipGoogle={() => { setSkipGoogle(true); search.reset(); }}
          />
        )}

        {stage === 'analyzing' && (pickedPlace || skipGoogle) && (
          <AnalyzingStage place={pickedPlace} skipGoogle={skipGoogle} />
        )}

        {pickedPlace && (stage === 'picking' || stage === 'form') && (
          <PickedSummary
            place={pickedPlace}
            onUnpick={() => setPickedPlace(null)}
            onAnalyze={handleAnalyze}
            disabled={!canAnalyze || activity.isSubmitting}
            missingFieldsHint={!hasAnyOptionalField}
          />
        )}

        {skipGoogle && !pickedPlace && stage !== 'analyzing' && stage !== 'result' && (
          <SkippedGoogleSummary
            onUndo={() => setSkipGoogle(false)}
            onAnalyze={handleAnalyze}
            disabled={!canAnalyze || activity.isSubmitting}
            missingFieldsHint={!hasAnyOptionalField}
          />
        )}

        {stage === 'result' && current && (
          <>
            <ResultStage
              output={current.output}
              onRetry={reset}
              retriesLeft={activity.retriesLeft}
              disabled={activity.isSubmitting}
              igHandle={igData.data?.instagram_username ?? (normalizedInstagram || null)}
              igRow={igData.data ?? null}
              igLoading={igRunning || (!!normalizedInstagram && !igData.data && (latestIgForHandle.isLoading || igData.isLoading))}
            />
            <AdminRedoButton onRedo={reset} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
          </>
        )}

        {activity.error && stage !== 'analyzing' && (
          <p className="text-sm text-destructive">Não foi possível gerar a análise. Tente novamente.</p>
        )}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────
// Stage components
// ────────────────────────────────────────────────────────────

interface FormStageProps {
  companyName: string;
  website: string; setWebsite: (v: string) => void;
  instagramUrl: string; setInstagramUrl: (v: string) => void;
  linkedinUrl: string; setLinkedinUrl: (v: string) => void;
  hasEnrolledWebsite: boolean;
  hasEnrolledInstagram: boolean;
  hasEnrolledLinkedIn: boolean;
  canSearch: boolean;
  isSearching: boolean;
  skipGoogle: boolean;
  onSearch: () => void;
  onSkipGoogle: () => void;
  error: string | null;
}

function FormStage(p: FormStageProps) {
  if (!p.companyName) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-8 text-center space-y-2">
        <p className="text-sm font-semibold">Não encontramos o nome da sua empresa no cadastro.</p>
        <p className="text-xs text-muted-foreground">
          Atualize seu perfil de credenciamento para que possamos buscar sua empresa no Google.
        </p>
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-foreground/80 leading-relaxed">
        Um cliente que nunca te conhece digita seu nome no Google. O que encontra?
        Vamos buscar <strong className="text-foreground">{p.companyName}</strong> no Google Maps,
        juntar com suas redes e gerar a análise ZMOT.
      </p>

      <div className="space-y-3">
        {!p.hasEnrolledWebsite && (
          <FieldRow label="Site da empresa">
            <Input
              value={p.website}
              onChange={(e) => p.setWebsite(e.target.value)}
              placeholder="https://www.suaempresa.com.br"
              className="bg-background"
              disabled={p.isSearching}
            />
          </FieldRow>
        )}

        {!p.hasEnrolledInstagram && (
          <FieldRow label="Instagram da empresa">
            <Input
              value={p.instagramUrl}
              onChange={(e) => p.setInstagramUrl(e.target.value.replace(/^@+/, ''))}
              placeholder="empresa (sem @)"
              className="bg-background"
              disabled={p.isSearching}
            />
          </FieldRow>
        )}

        {!p.hasEnrolledLinkedIn && (
          <FieldRow label="LinkedIn da empresa">
            <Input
              value={p.linkedinUrl}
              onChange={(e) => p.setLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/company/suaempresa"
              className="bg-background"
              disabled={p.isSearching}
            />
          </FieldRow>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          Vamos procurar sua empresa no Google Maps
        </span>
        <Button onClick={p.onSearch} disabled={!p.canSearch || p.isSearching || p.skipGoogle} className="gap-2">
          {p.isSearching ? (
            <><Loader2 className="w-4 h-4 animate-spin" />Buscando no Google…</>
          ) : (
            <><Search className="w-4 h-4" />Buscar empresa</>
          )}
        </Button>
      </div>

      {!p.isSearching && !p.skipGoogle && (
        <button
          type="button"
          onClick={p.onSkipGoogle}
          className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
        >
          Não tenho perfil no Google Meu Negócio — continuar sem essa análise
        </button>
      )}

      {p.isSearching && (
        <p className="text-xs text-muted-foreground">A busca pode levar até 1 minuto. Aguarde sem fechar a página.</p>
      )}
      {p.error && (
        <p className="text-sm text-destructive">{p.error}</p>
      )}
    </>
  );
}

function FieldRow({ label, required, prefilled, children }: {
  label: string; required?: boolean; prefilled?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-sm font-medium text-foreground">
        {label}
        {required && <span className="text-primary">*</span>}
        {prefilled && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-widest px-1.5 py-0.5">
            do cadastro
          </span>
        )}
      </label>
      {children}
    </div>
  );
}

interface PickStageProps {
  companyName: string;
  candidates: PlaceCandidate[];
  onPick: (p: PlaceCandidate) => void;
  onBack: () => void;
  onSearchAgain: () => void;
  onSkipGoogle: () => void;
}

function PickStage({ companyName, candidates, onPick, onBack, onSearchAgain, onSkipGoogle }: PickStageProps) {
  if (candidates.length === 0) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm">
          <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 -ml-2 h-8">
            <ChevronLeft className="w-4 h-4" />Voltar
          </Button>
        </div>
        <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-8 text-center space-y-3">
          <p className="text-sm font-semibold">Não encontramos &quot;{companyName}&quot; no Google Maps.</p>
          <p className="text-xs text-muted-foreground">
            Tente um nome mais específico (ex.: incluir cidade) e busque novamente.
            Se sua empresa ainda não tem perfil no Google Meu Negócio, você pode
            seguir sem essa análise.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={onSearchAgain}>
              Buscar de novo
            </Button>
            <Button size="sm" onClick={onSkipGoogle}>
              Continuar sem Google
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Encontramos <strong className="text-foreground">{candidates.length}</strong> {candidates.length === 1 ? 'resultado' : 'resultados'} para &quot;{companyName}&quot;. Selecione o seu.
        </p>
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5 h-8">
          <ChevronLeft className="w-4 h-4" />Voltar
        </Button>
      </div>
      <ul className="space-y-2">
        {candidates.map((c, i) => (
          <li key={c.placeId ?? i}>
            <button
              type="button"
              onClick={() => onPick(c)}
              className="w-full text-left rounded-lg border border-border bg-card hover:border-primary hover:shadow-sm transition-all px-4 py-3 group"
            >
              <div className="flex items-start gap-3">
                <Building2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-foreground leading-tight truncate">{c.title}</p>
                  {c.address && (
                    <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{c.address}</p>
                  )}
                  <div className="flex items-center gap-3 mt-1.5 text-xs">
                    {c.totalScore != null && (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300 font-semibold">
                        <Star className="w-3 h-3 fill-current" />
                        {c.totalScore.toFixed(1)} <span className="text-muted-foreground font-normal">({c.reviewsCount})</span>
                      </span>
                    )}
                    {c.categoryName && (
                      <span className="text-muted-foreground">{c.categoryName}</span>
                    )}
                    {c.phone && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Phone className="w-3 h-3" />{c.phone}
                      </span>
                    )}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
              </div>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function PickedSummary({ place, onUnpick, onAnalyze, disabled, missingFieldsHint }: {
  place: PlaceCandidate; onUnpick: () => void; onAnalyze: () => void; disabled: boolean; missingFieldsHint: boolean;
}) {
  return (
    <div className="rounded-lg border-2 border-primary/40 bg-primary/[0.04] px-4 py-3 space-y-3">
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-primary text-primary-foreground shrink-0">
          <Building2 className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Empresa selecionada</p>
          <p className="font-semibold text-foreground leading-tight">{place.title}</p>
          {place.address && <p className="text-xs text-muted-foreground mt-0.5">{place.address}</p>}
          {place.totalScore != null && (
            <p className="text-xs mt-1">
              <span className="text-amber-600 dark:text-amber-300 font-semibold">★ {place.totalScore.toFixed(1)}</span>
              <span className="text-muted-foreground"> · {place.reviewsCount} avaliações</span>
            </p>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={onUnpick} className="text-xs h-7">Trocar</Button>
      </div>
      {missingFieldsHint && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded px-3 py-2">
          Informe ao menos um dos campos acima — Website, Instagram ou LinkedIn — para enviar ao Maestro.
        </p>
      )}
      <div className="flex justify-end">
        <Button onClick={onAnalyze} disabled={disabled} className="gap-2">
          <Sparkles className="w-4 h-4" />Enviar ao Maestro
        </Button>
      </div>
    </div>
  );
}

function AnalyzingStage({ place, skipGoogle }: { place: PlaceCandidate | null; skipGoogle: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-4 py-8 text-center space-y-3">
      <Loader2 className="w-6 h-6 animate-spin text-primary mx-auto" />
      <p className="text-sm font-semibold">
        {place ? `Analisando a presença digital de ${place.title}…` : 'Analisando sua presença digital…'}
      </p>
      <p className="text-xs text-muted-foreground">
        {skipGoogle
          ? 'Cruzando redes sociais e site para o retrato ZMOT (sem dados do Google Meu Negócio).'
          : 'Cruzando Google Maps, redes sociais e site para o retrato ZMOT.'}
      </p>
    </div>
  );
}

function SkippedGoogleSummary({
  onUndo, onAnalyze, disabled, missingFieldsHint,
}: {
  onUndo: () => void;
  onAnalyze: () => void;
  disabled: boolean;
  missingFieldsHint: boolean;
}) {
  return (
    <div className="rounded-lg border-2 border-dashed border-border bg-muted/20 px-4 py-3 space-y-3">
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-muted text-muted-foreground shrink-0">
          <Building2 className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Sem perfil no Google</p>
          <p className="font-semibold text-foreground leading-tight">Continuar sem dados do Google Meu Negócio</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            A análise vai usar website, Instagram e LinkedIn. Os canais Google ficam marcados como
            <strong className="text-foreground"> ausentes</strong> no relatório — o Maestro vai
            recomendar criar o perfil como ação de quick-win se for relevante.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onUndo} className="text-xs h-7">
          Buscar Google
        </Button>
      </div>
      {missingFieldsHint && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded px-3 py-2">
          Informe ao menos um dos campos acima — Website, Instagram ou LinkedIn — para enviar ao Maestro.
        </p>
      )}
      <div className="flex justify-end">
        <Button onClick={onAnalyze} disabled={disabled} className="gap-2">
          <Sparkles className="w-4 h-4" />Enviar ao Maestro
        </Button>
      </div>
    </div>
  );
}

function ResultStage({
  output,
  onRetry,
  retriesLeft,
  disabled,
  igHandle,
  igRow,
  igLoading,
}: {
  output: ZmotOutput;
  onRetry: () => void;
  retriesLeft: number;
  disabled: boolean;
  igHandle: string | null;
  igRow: AnalysisRow | null;
  igLoading: boolean;
}) {
  const igExtracted = igRow?.scraped_data?.extracted ?? null;
  const igFeedback = igRow?.analysis_result ?? null;

  return (
    <div className="space-y-5">
      {output?.overall_narrative && (
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Leitura do Maestro</p>
          <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{output?.overall_narrative}</ResponseMarkdown></div>
        </div>
      )}

      {output?.channel_audits && output?.channel_audits.filter((c) => CHANNEL_META[c.channel]).length > 0 && (
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Auditoria por canal</p>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {output?.channel_audits?.filter((c) => CHANNEL_META[c.channel]).map((c, i) => {
              const m = CHANNEL_META[c.channel];
              const s = STATUS_STYLES[c.status] ?? { label: c.status ?? '—', tone: STATUS_STYLES.ausente.tone };
              const Icon = m?.Icon ?? Globe;
              return (
                <li key={i} className="rounded-lg border border-border bg-card px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <Icon className={`w-3.5 h-3.5 ${m?.tone ?? 'text-foreground'}`} />
                      <span className="font-semibold text-sm text-foreground">{m?.label ?? c.channel}</span>
                    </div>
                    <span className={`inline-block rounded-full border text-sm font-bold uppercase tracking-widest px-2 py-0.5 ${s.tone}`}>
                      {s.label}
                    </span>
                  </div>
                  <p className="text-sm text-foreground/80 leading-relaxed">{c.finding}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {igHandle && (igLoading || igExtracted) && (
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
            Análise do Instagram (@{igHandle})
          </p>
          {igExtracted ? (
            <InstagramSummary data={igExtracted} feedback={igFeedback} />
          ) : (
            <div className="rounded-lg border border-border bg-card p-6 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Analisando seu Instagram…
            </div>
          )}
        </div>
      )}

      {output?.quick_wins && output?.quick_wins.length > 0 && (
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Quick wins (7 dias)</p>
          <ul className="space-y-1.5">
            {output?.quick_wins?.map((q, i) => (
              <li key={i} className="rounded-md bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-sm text-foreground/85 leading-relaxed">
                <span className="text-emerald-600 dark:text-emerald-300 font-bold mr-2">✓</span>{q}
              </li>
            ))}
          </ul>
        </div>
      )}

      {output?.priority_actions && output?.priority_actions.length > 0 && (
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Prioridades 30 dias</p>
          <ol className="space-y-1.5">
            {output?.priority_actions?.map((a, i) => (
              <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 flex items-start gap-2 text-sm text-foreground/85">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">{i + 1}</span>
                <span className="leading-relaxed">{a}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
