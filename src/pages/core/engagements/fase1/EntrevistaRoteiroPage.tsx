import { Navigate, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { RoteiroRespostas } from "@/components/core/RoteiroRespostas";

/**
 * Página do Roteiro de Entrevista — wrapper fino do `RoteiroRespostas`
 * (o miolo também é usado na aba Respostas do detalhe da empresa).
 * Montada dentro da seção Empresas
 * (`/core/empresas/:companyId/engagements/:engagementId/entrevistas/:meetingId/roteiro`).
 */
export default function EntrevistaRoteiroPage() {
  const { engagementId, meetingId } = useParams<{
    engagementId: string;
    meetingId: string;
  }>();
  const { isStaff, isLoading: roleLoading } = useCoreRole();

  if (roleLoading) return <Skeleton className="h-96 w-full" />;
  // Roteiro is a consultor-only tool — the interview questions are asked
  // of the interviewee live during the meeting, not previewed beforehand.
  if (!isStaff) {
    return (
      <Navigate
        to={`/core/engagements/${engagementId}/imersao`}
        replace
      />
    );
  }
  if (!meetingId) {
    return <p className="text-muted-foreground">Reunião não encontrada.</p>;
  }

  // Aberta dentro do layout da empresa: o CorePageHeader do roteiro diz a
  // fase; o link de volta é o da barra da empresa.
  return <RoteiroRespostas meetingId={meetingId} pageHeader />;
}
