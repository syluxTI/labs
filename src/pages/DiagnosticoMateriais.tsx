import { useEffect } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useUserDiagnosticSession } from "@/hooks/useDiagnosticFlow";
import { useMaterialStatuses } from "@/hooks/useMaterialStatuses";
import { MateriaisSection } from "@/components/diagnostico/MateriaisSection";
import { getMateriaisPorPilar } from "@/data/materiais-validacao";

const DiagnosticoMateriais = () => {
  const { pilar } = useParams<{ pilar: string }>();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading, company } = useAuthContext();
  const { session, getOrCreateSession } = useUserDiagnosticSession();
  const { statusMap, markUploaded, markNotAvailable, unmark } = useMaterialStatuses(session?.id || null);

  useEffect(() => {
    if (company && !session && !getOrCreateSession.isPending) {
      getOrCreateSession.mutate();
    }
  }, [company, session, getOrCreateSession]);

  if (authLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!pilar) return <Navigate to="/vanguard/diagnostico" replace />;

  const materiais = getMateriaisPorPilar(pilar);
  if (materiais.length === 0) return <Navigate to="/vanguard/diagnostico" replace />;

  return (
    <div className="min-h-[calc(100vh-3.5rem)] flex items-center justify-center p-4 py-12">
      <MateriaisSection
        materiais={materiais}
        materialStatuses={statusMap}
        sessionId={session?.id || ""}
        companyId={company?.id || ""}
        onUploadSuccess={(materialId, fileUrl) => markUploaded(materialId, fileUrl)}
        onMarkNotAvailable={markNotAvailable}
        onUnmarkNotAvailable={unmark}
        onContinue={() => navigate("/vanguard/diagnostico")}
      />
    </div>
  );
};

export default DiagnosticoMateriais;
