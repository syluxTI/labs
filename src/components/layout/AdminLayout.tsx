import { Suspense } from "react";
import { Outlet, Navigate } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AdminSidebar } from "./AdminSidebar";
import { AdminHeader } from "./AdminHeader";
import { useAuthContext } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";

export function AdminLayout() {
  const { isAuthenticated, isLoading, role } = useAuthContext();

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-64">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  // Redirect if not authenticated
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Only admin and director can access admin panel
  if (role !== 'admin' && role !== 'director') {
    return <Navigate to="/vanguard" replace />;
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-background">
        <AdminSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <AdminHeader />
          <main className="flex-1 p-6 overflow-auto">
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
