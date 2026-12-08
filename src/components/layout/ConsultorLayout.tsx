import { Suspense, useEffect } from "react";
import { Outlet, Navigate, useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { consumirPedidoEmpresa } from "@/lib/vanguard-chat-link";
import { SidebarProvider } from "@/components/ui/sidebar";
import { ConsultorSidebar } from "./ConsultorSidebar";
import { ConsultorHeader } from "./ConsultorHeader";
import { CsPendingTasksNotice } from "./CsPendingTasksNotice";
import { CsCronogramaTodayNotice } from "./CsCronogramaTodayNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";

export function ConsultorLayout() {
  const { isAuthenticated, isLoading, role } = useAuthContext();
  const navigate = useNavigate();
  const autorizado = isAuthenticated && (role === "consultant" || role === "cs");

  // Veio deslogado pelo link do e-mail de aviso do chat (guardado no
  // VanguardDispatch): depois do login, leva à conversa no Inbox. Logado, o
  // próprio Inbox lê o ?empresa= da URL.
  useEffect(() => {
    if (!autorizado) return;
    const empresa = consumirPedidoEmpresa("");
    if (empresa) navigate("/vanguard/inbox", { state: { companyId: empresa } });
  }, [autorizado, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-[300px]">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (role !== 'consultant' && role !== 'cs') {
    return <Navigate to="/vanguard" replace />;
  }

  return (
    <SidebarProvider>
      <CsPendingTasksNotice />
      <CsCronogramaTodayNotice />
      {/* O aviso de mensagem nova do Vanguard (VanguardIncomingMessageToaster)
          fica no App: roda em qualquer página, não só neste portal. */}
      <div className="min-h-screen flex w-full bg-background">
        <ConsultorSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <ConsultorHeader />
          <main className="flex-1 overflow-auto p-6">
            <Suspense fallback={<PageChunkFallback />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

// Fallback enquanto o chunk da página (lazy em VanguardDispatch) é baixado.
// Fica dentro do layout de propósito: sidebar e header continuam montados.
function PageChunkFallback() {
  return (
    <div className="space-y-4">
      <SkeletonLines lines={2} className="max-w-md" label="Carregando página" />
      <SkeletonRows rows={5} />
    </div>
  );
}
