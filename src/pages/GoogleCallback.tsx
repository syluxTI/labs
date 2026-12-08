import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";

/**
 * Página de sucesso/erro do popup OAuth do Google. O edge function
 * `google-calendar-auth` redireciona pra cá em vez de tentar retornar HTML
 * direto — o gateway de Functions do Supabase força `Content-Type: text/plain`
 * + sandbox CSP, então HTML puro era renderizado como texto.
 *
 * Lógica:
 *   1. Lê `?status=success|error&message=...` da URL.
 *   2. Mostra ✅ ou ❌ + a mensagem.
 *   3. Auto-fecha a janela depois de 3s (a janela é popup; o parent
 *      `useConnectGoogleCalendar` faz polling de `popup.closed` e
 *      atualiza o resto).
 */
export default function GoogleCallback() {
  const [searchParams] = useSearchParams();
  const status = (searchParams.get("status") || "success").toLowerCase();
  const message =
    searchParams.get("message") ||
    (status === "success"
      ? "Google Calendar conectado com sucesso!"
      : "Não foi possível conectar o Google Calendar.");
  const isSuccess = status === "success";

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        window.close();
      } catch {
        /* navegador pode bloquear close em alguns casos — ok, ignore */
      }
    }, 3000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      style={{
        fontFamily: "system-ui, sans-serif",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        minHeight: "100vh",
        margin: 0,
        background: "#f8f9fa",
      }}
    >
      <div
        style={{
          textAlign: "center",
          padding: "2rem",
          borderRadius: 12,
          background: "white",
          boxShadow: "0 4px 20px rgba(0,0,0,0.1)",
          maxWidth: 400,
        }}
      >
        <div
          style={{
            fontSize: "3rem",
            marginBottom: "1rem",
            color: isSuccess ? "#22c55e" : "#ef4444",
            display: "inline-flex",
          }}
        >
          {isSuccess ? (
            <CheckCircle2 size={56} />
          ) : (
            <XCircle size={56} />
          )}
        </div>
        <p
          style={{
            color: isSuccess ? "#22c55e" : "#ef4444",
            fontSize: "1.1rem",
            fontWeight: 600,
            margin: 0,
          }}
        >
          {message}
        </p>
        <p
          style={{
            color: "#666",
            marginTop: "1rem",
            fontSize: "0.875rem",
          }}
        >
          Esta janela será fechada automaticamente...
        </p>
      </div>
    </div>
  );
}
