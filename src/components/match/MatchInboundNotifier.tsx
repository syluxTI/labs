import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Handshake } from "lucide-react";
import { toast } from "sonner";
import { useUnreadReceivedMatchesCount } from "@/hooks/match";

// Chave de sessionStorage com o último count que o usuário já viu via toast.
// Se o count atual for maior, mostramos um novo toast (caso receba match novo
// no meio da sessão). Reseta automaticamente quando o navegador fecha.
const SEEN_KEY = "match-inbound-notif-seen-count";

/**
 * Renderiza-se silenciosamente dentro do layout do cliente; quando o usuário
 * entra na plataforma com matches não lidos, dispara um toast com botão de
 * atalho pra `/match`. Não tem UI própria.
 */
export function MatchInboundNotifier() {
  const { data: count = 0 } = useUnreadReceivedMatchesCount();
  const navigate = useNavigate();
  // Trava contra re-disparo durante o React StrictMode (mounts duplos em dev).
  const lastNotified = useRef<number | null>(null);

  useEffect(() => {
    if (count <= 0) return;

    const seenStr = sessionStorage.getItem(SEEN_KEY);
    const seen = seenStr ? parseInt(seenStr, 10) || 0 : 0;
    if (count <= seen) return;
    if (lastNotified.current === count) return;

    lastNotified.current = count;
    sessionStorage.setItem(SEEN_KEY, String(count));

    const message =
      count === 1
        ? "Uma empresa deu match com você no BRL Match!"
        : `${count} empresas deram match com você no BRL Match!`;

    toast(message, {
      icon: <Handshake className="w-4 h-4 text-brl-primary" />,
      duration: 12000,
      // `!` força !important pra sobrescrever o `bg-primary` global do Toaster.
      classNames: {
        actionButton:
          "!bg-brl-primary hover:!bg-brl-primary-hover !text-white !font-semibold",
      },
      action: {
        label: "Ver matches",
        onClick: () => navigate("/match/matches"),
      },
    });
  }, [count, navigate]);

  return null;
}
