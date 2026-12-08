import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { translateAuthError } from "@/lib/auth-recovery";
import { Loader2 } from "lucide-react";

// Tokens are single-use; StrictMode double-mounts the effect in dev, and two
// concurrent verifyOtp calls on the same token make the second report
// "expired". Share one in-flight verification per token.
let verifyCache: { tokenHash: string; promise: Promise<{ error: { message: string } | null }> } | null = null;
function verifyOtpOnce(tokenHash: string, type: "recovery" | "email" | "signup" | "magiclink" | "invite") {
  if (!verifyCache || verifyCache.tokenHash !== tokenHash) {
    verifyCache = { tokenHash, promise: supabase.auth.verifyOtp({ token_hash: tokenHash, type }) };
  }
  return verifyCache.promise;
}

/**
 * Handles Supabase email confirmation links.
 * URL format: /auth/confirm?token_hash=...&type=recovery&next=/reset-password
 */
export default function AuthConfirm() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tokenHash = searchParams.get("token_hash");
    const type = searchParams.get("type") as "recovery" | "email" | "signup" | "magiclink" | "invite";
    const nextParam = searchParams.get("next") || searchParams.get("redirect_to");

    if (!tokenHash || !type) {
      navigate("/login", { replace: true });
      return;
    }

    verifyOtpOnce(tokenHash, type)
      .then(({ error }) => {
        if (error) {
          setError(translateAuthError(error.message));
          return;
        }
        // Honor ?next= when present. CORE leaders are sent with
        // next=/core/reset-password so they see the CORE-branded set-password
        // screen; BRL Labs users default to /reset-password.
        if (nextParam) {
          navigate(nextParam, { replace: true });
        } else if (type === "recovery") {
          navigate("/reset-password", { replace: true });
        } else {
          navigate("/", { replace: true });
        }
      });
  }, [searchParams, navigate]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center space-y-4">
          <p className="text-destructive">{error}</p>
          <button
            onClick={() => navigate("/forgot-password")}
            className="text-sm text-primary underline"
          >
            Solicitar novo link
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary" />
    </div>
  );
}
