import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { OnboardingTabs } from "@/components/onboarding/OnboardingTabs";
import { useOnboardingProgress } from "@/hooks/useOnboarding";

const Onboarding = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading: authLoading, company, profile } = useAuthContext();
  const { isLoading: onboardingLoading } = useOnboardingProgress();

  const isLoading = authLoading || onboardingLoading;

  // O onboarding pertence ao DONO da própria empresa. Operando como empresa
  // secundária (membro, empresa ativa ≠ primária), o cliente não onboarda.
  const isPrimaryCompany = !!company && company.id === profile?.company_id;

  // Redirect se não autenticado
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [isLoading, isAuthenticated, navigate]);

  // Membro de empresa secundária não passa pelo onboarding — manda pro produto.
  useEffect(() => {
    if (!isLoading && isAuthenticated && company && !isPrimaryCompany) {
      navigate('/vanguard', { replace: true });
    }
  }, [isLoading, isAuthenticated, company, isPrimaryCompany, navigate]);

  // Redirect para perfil da empresa se o typeform não foi respondido (só dono
  // primário). Usamos main_pain_points (campo do typeform) em vez de segment,
  // que o admin pode pré-preencher na criação da empresa via AdminEmpresas.
  useEffect(() => {
    if (!isLoading && isPrimaryCompany && company && !company.main_pain_points) {
      navigate('/perfil-empresa', { replace: true });
    }
  }, [isLoading, isPrimaryCompany, company, navigate]);

  // Loading state ou aguardando redirect
  if (isLoading || !isAuthenticated) {
    return (
      <div className="max-w-3xl mx-auto space-y-8 animate-fade-in py-8">
        <Skeleton className="h-12 w-64 mx-auto" />
        <Skeleton className="h-6 w-96 mx-auto" />
        <div className="space-y-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  const handleOnboardingComplete = () => {
    // Navegar para o dashboard (que vai mostrar o Insight 360°)
    navigate("/", { replace: true });
  };

  return (
    <div className="py-6 px-4">
      <OnboardingTabs onComplete={handleOnboardingComplete} />
    </div>
  );
};

export default Onboarding;
