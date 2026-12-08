import { Navigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { BoasVindasPanel } from "@/components/academia/admin/BoasVindasPanel";
import { DiagnosticoPanel } from "@/components/academia/admin/DiagnosticoPanel";
import { ImportacaoDiagnosticoPanel } from "@/components/academia/admin/ImportacaoDiagnosticoPanel";
import { CertificadoPanel } from "@/components/academia/admin/CertificadoPanel";

/**
 * Admin da jornada: o que o aluno vê ANTES da trilha.
 *
 * Ordem: boas-vindas → diagnóstico → devolutiva → trilha. A trilha abre assim
 * que o diagnóstico é concluído — a devolutiva é anunciada e marcada em
 * paralelo, não é porteiro.
 */
export default function AcademiaAdminJornada() {
  const { isStaff } = useAuthContext();
  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Jornada do aluno</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O aluno assiste às boas-vindas, preenche o diagnóstico, marca a devolutiva e entra
          na trilha.
        </p>
      </header>

      <div className="space-y-6">
        <BoasVindasPanel />
        <ImportacaoDiagnosticoPanel />
        <DiagnosticoPanel />
        <CertificadoPanel />
      </div>
    </div>
  );
}
