import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { useTodayCronogramaEvents } from "@/hooks/useCsCronograma";

export function CsCronogramaTodayNotice() {
  const { user, role } = useAuthContext();
  const navigate = useNavigate();
  const { data: events = [], isSuccess } = useTodayCronogramaEvents();

  useEffect(() => {
    const eligible = role === "cs" || role === "consultant";
    if (!eligible || !user?.id || !isSuccess || events.length === 0) return;

    const flagKey = `cs-cronograma-toast:${user.id}:${format(new Date(), "yyyy-MM-dd")}`;
    if (sessionStorage.getItem(flagKey)) return;
    sessionStorage.setItem(flagKey, "1");

    toast.info(
      events.length === 1
        ? "Voce tem 1 evento hoje"
        : `Voce tem ${events.length} eventos hoje`,
      {
        description: "Confira os detalhes no Cronograma.",
        duration: 8000,
        action: {
          label: "Ver cronograma",
          onClick: () => navigate("/vanguard/cronograma"),
        },
        actionButtonStyle: {
          backgroundColor: "#93000E",
          color: "#fff",
        },
      },
    );
  }, [role, user?.id, isSuccess, events.length, navigate]);

  return null;
}
