import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export function CsPendingTasksNotice() {
  const { user, role } = useAuthContext();
  const navigate = useNavigate();

  const { data: pendingTasksCount = 0, isSuccess } = useQuery({
    queryKey: ['consultor-pending-tasks-count', user?.id],
    queryFn: async () => {
      if (!user?.id) return 0;
      const { count } = await supabase
        .from('company_tasks')
        .select('*', { count: 'exact', head: true })
        .eq('assigned_to', user.id)
        .neq('status', 'completed');
      return count || 0;
    },
    enabled: !!user?.id && (role === 'cs' || role === 'consultant'),
  });

  useEffect(() => {
    if ((role !== 'cs' && role !== 'consultant') || !user?.id || !isSuccess || pendingTasksCount <= 0) return;

    const flagKey = `cs-pending-tasks-notice:${user.id}`;
    if (sessionStorage.getItem(flagKey)) return;
    sessionStorage.setItem(flagKey, '1');

    toast.info(
      pendingTasksCount === 1
        ? 'Voce tem 1 tarefa pendente'
        : `Voce tem ${pendingTasksCount} tarefas pendentes`,
      {
        description: 'Acompanhe os prazos no menu Tarefas.',
        duration: 8000,
        action: {
          label: 'Ver tarefas',
          onClick: () => navigate('/vanguard/tarefas'),
        },
        actionButtonStyle: {
          backgroundColor: '#93000E',
          color: '#fff',
        },
      }
    );
  }, [role, user?.id, isSuccess, pendingTasksCount, navigate]);

  return null;
}
