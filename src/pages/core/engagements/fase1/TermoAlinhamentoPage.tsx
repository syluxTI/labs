import { Link, useParams, useNavigate } from "react-router-dom";
import { useState, useEffect } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useSignArtifact,
  useUpsertArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FileSignature,
  Handshake,
  Loader2,
} from "lucide-react";
import {
  CabecalhoDaPagina,
  Cartao,
  Etiqueta,
} from "@/components/core/cliente/ds";
import { TERMO_ALINHAMENTO_CLAUSES } from "@/data/core/termo-alinhamento";
import { TermoAlinhamentoPdf } from "@/components/core/pdf/TermoAlinhamentoPdf";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import {
  uploadCorePdf,
  buildCorePdfPath,
  getCoreDocumentSignedUrl,
} from "@/lib/core-document-upload";
import { useEngagement } from "@/hooks/core/useEngagements";
import { CICLO_LABELS } from "@/lib/core-methodology";
import { coreClient } from "@/integrations/supabase/core-client";

export default function TermoAlinhamentoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const navigate = useNavigate();
  const { isOwner, isStaff } = useCoreRole();
  const { profile } = useAuthContext();

  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const { data: artifact, isLoading: artifactLoading } = useArtifactByType(
    cycle?.id,
    "termo_alinhamento",
  );

  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();

  const [checked, setChecked] = useState(false);
  const isSigned = artifact?.status === "signed";

  useEffect(() => {
    if (isSigned) setChecked(true);
  }, [isSigned]);

  if (cycleLoading || artifactLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  if (!cycle) {
    return (
      <div className="max-w-xl">
        <p className="text-muted-foreground">
          Este engagement ainda não tem um ciclo ativo.
        </p>
      </div>
    );
  }

  async function handleSign() {
    if (!cycle || !engagementId || !profile?.id) return;
    // Create or update artifact to capture who acknowledged which clauses.
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "termo_alinhamento",
      content: {
        clauses: TERMO_ALINHAMENTO_CLAUSES,
        acknowledged_at: new Date().toISOString(),
      },
      status: "review",
    });
    const signed = await sign.mutateAsync(saved.id);

    // Render the signed termo as a PDF and upload to the documents
    // bucket. Failure here doesn't block the journey — the artifact is
    // already signed; we just won't have the file in storage.
    try {
      const path = buildCorePdfPath({
        ownerUserId: profile.id,
        engagementId,
        cycleId: cycle.id,
        artifactType: "termo_alinhamento",
      });
      await uploadCorePdf(
        <TermoAlinhamentoPdf
          empresa={engagement?.company_name ?? "Empresa"}
          dono={engagement?.owner_name ?? engagement?.owner_email ?? "—"}
          ciclo={
            cycle?.ciclo_maturidade
              ? CICLO_LABELS[
                  cycle.ciclo_maturidade as keyof typeof CICLO_LABELS
                ]
              : "—"
          }
          signedAt={signed.signed_at ?? new Date().toISOString()}
        />,
        path,
      );
      // Persist the bucket path on the artifact so future loads can
      // generate a fresh signed URL without re-uploading.
      await coreClient
        .from("artifacts")
        .update({ file_url: path })
        .eq("id", saved.id);
    } catch (err) {
      console.warn("termo PDF upload failed", err);
    }

    navigate(`/core/engagements/${engagementId}`);
  }

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? null;
  const awaitingOwner = !isSigned && isOwner;

  async function handleDownload() {
    // Prefer the version archived in the bucket. If none (older
    // signatures predate the bucket), regenerate and download client-side.
    if (artifact?.file_url) {
      const url = await getCoreDocumentSignedUrl(artifact.file_url, 60);
      if (url) {
        window.open(url, "_blank");
        return;
      }
    }
    downloadPdf(
      <TermoAlinhamentoPdf
        empresa={engagement?.company_name ?? "Empresa"}
        dono={engagement?.owner_name ?? engagement?.owner_email ?? "—"}
        ciclo={
          cycle?.ciclo_maturidade
            ? CICLO_LABELS[cycle.ciclo_maturidade as keyof typeof CICLO_LABELS]
            : "—"
        }
        signedAt={artifact?.signed_at ?? null}
      />,
      `termo-alinhamento-${(engagement?.company_name ?? "cliente").replace(/\s+/g, "-").toLowerCase()}`,
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* Enquanto o termo não é assinado, o início redireciona para cá — um
          "voltar" levaria o dono de volta a esta mesma tela. */}
      {awaitingOwner ? null : (
        <Link
          to={`/core/engagements/${engagementId}`}
          className="group inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          Voltar ao Mapa do CORE
        </Link>
      )}

      <CabecalhoDaPagina
        sobretitulo={
          <span className="inline-flex items-center gap-1.5">
            {awaitingOwner ? (
              <Handshake className="h-4 w-4" aria-hidden />
            ) : (
              <FileSignature className="h-4 w-4" aria-hidden />
            )}
            {awaitingOwner ? "Primeiro passo" : "Fase 1 de 6 · Imersão"}
          </span>
        }
        titulo={
          awaitingOwner
            ? `Boas-vindas ao CORE${firstName ? `, ${firstName}` : ""}`
            : "Termo de Alinhamento"
        }
        descricao={
          awaitingOwner
            ? "Antes de começar, leia os combinados do programa — o que o CORE faz, o que não faz e o que esperamos de cada lado. Leva poucos minutos e libera a sua jornada."
            : "Os combinados que orientam o ciclo: limites da metodologia e responsabilidades de cada lado."
        }
        acoes={
          isSigned ? (
            <>
              <Etiqueta tom="sucesso" icone={Check}>
                Assinado
              </Etiqueta>
              <Button variant="outline" size="sm" className="rounded-full" onClick={handleDownload}>
                <Download className="h-4 w-4" /> Baixar PDF
              </Button>
            </>
          ) : null
        }
      />

      <Cartao as="section" aria-label="Cláusulas do termo" className="divide-y divide-border overflow-hidden">
        {TERMO_ALINHAMENTO_CLAUSES.map((clause, idx) => (
          <div key={clause.id} className="flex gap-4 p-5 md:px-7 md:py-6">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-core-brand-soft text-xs font-semibold tabular-nums text-core-brand-ink">
              {idx + 1}
            </span>
            <div className="min-w-0 pt-1">
              <p className="font-medium leading-snug">{clause.title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {clause.body}
              </p>
            </div>
          </div>
        ))}
      </Cartao>

      {isSigned ? (
        <p className="text-center text-sm text-muted-foreground">
          Documento assinado em{" "}
          {artifact?.signed_at
            ? new Date(artifact.signed_at).toLocaleString("pt-BR")
            : ""}
          .
        </p>
      ) : isOwner ? (
        // Fica colado no rodapé enquanto o dono lê: o próximo passo está
        // sempre à vista, sem precisar rolar até o fim para descobrir.
        // No mobile sobe acima do botão flutuante do chat (bottom-right).
        <div className="sticky bottom-24 z-10 rounded-2xl border border-core-brand/40 bg-card/95 p-5 shadow-core-lg backdrop-blur md:bottom-6 md:px-6">
          <label className="flex cursor-pointer items-start gap-3">
            <Checkbox
              checked={checked}
              onCheckedChange={(v) => setChecked(v === true)}
              id="consent"
              className="mt-0.5"
            />
            <span className="text-sm leading-relaxed">
              Eu, <strong>{profile?.full_name ?? "—"}</strong>, na qualidade
              de dono da empresa cliente, li e concordo com os limites e as
              responsabilidades descritos acima.
            </span>
          </label>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Em seguida você começa a Imersão: sua entrevista, os líderes e os
              documentos.
            </p>
            <Button
              onClick={handleSign}
              disabled={!checked || upsert.isPending || sign.isPending}
            >
              {upsert.isPending || sign.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Assinar e começar
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : isStaff ? (
        <p className="rounded-2xl border border-dashed border-border px-5 py-4 text-sm text-muted-foreground">
          Aguardando assinatura do dono. Staff não pode assinar em nome do
          cliente.
        </p>
      ) : null}
    </div>
  );
}
