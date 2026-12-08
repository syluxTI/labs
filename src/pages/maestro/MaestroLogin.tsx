import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import maestroLogo from '@/assets/maestro-product-logo.png';

export default function MaestroLogin() {
  const navigate = useNavigate();
  const { signInWithEmail, resetPasswordForEmail, isAuthenticated, loading: authLoading } = useAuth();
  const { toast } = useToast();

  // Code gate — anon RPC tells us if any active event exists.
  const { data: hasActiveEvent, isLoading: gateLoading } = useQuery({
    queryKey: ['maestro-has-active-event'],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await maestroClient.rpc('has_active_event' as never);
      if (error) throw error;
      return Boolean(data);
    },
    enabled: !isAuthenticated,
    staleTime: 30_000,
  });

  const [code, setCode] = useState('');
  const [codeVerified, setCodeVerified] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  if (isAuthenticated && !authLoading) {
    return <Navigate to="/maestro" replace />;
  }

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setCodeError('Informe o código do dia.');
      return;
    }
    setCheckingCode(true);
    setCodeError(null);
    try {
      const { data, error } = await maestroClient.rpc(
        'validate_active_event_code' as never,
        { p_code: trimmed } as never,
      );
      if (error) {
        setCodeError('Erro ao verificar o código. Tente novamente.');
        return;
      }
      if (!data) {
        setCodeError('Código inválido. Verifique com o organizador.');
        return;
      }
      setCodeVerified(true);
    } finally {
      setCheckingCode(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoginLoading(true);
    setLoginError(null);
    const { error } = await signInWithEmail(email.trim(), password);
    if (error) {
      setLoginError(error.message === 'Invalid login credentials'
        ? 'E-mail ou senha incorretos.'
        : error.message);
    } else {
      navigate('/maestro', { replace: true });
    }
    setLoginLoading(false);
  };

  const handleForgotPassword = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      toast({ title: 'Informe seu e-mail', description: 'Digite seu e-mail acima para receber o link de redefinição.', variant: 'destructive' });
      return;
    }
    const { error } = await resetPasswordForEmail(trimmed);
    if (error) {
      toast({ title: 'Erro', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'E-mail enviado', description: 'Verifique sua caixa de entrada para redefinir a senha.' });
    }
  };

  const renderBody = () => {
    if (authLoading || gateLoading) {
      return (
        <div className="flex items-center justify-center h-48">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      );
    }

    if (!hasActiveEvent) {
      return (
        <div className="space-y-5 rounded-2xl border border-border bg-card p-6 md:p-8 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-muted flex items-center justify-center">
            <Clock className="w-6 h-6 text-muted-foreground" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-foreground">Acesso de demonstração expirado</h2>
            <p className="text-sm text-muted-foreground">
              O acesso de demonstração ao MaestroIA expirou. Entre em contato com o
              organizador do evento para mais informações.
            </p>
          </div>
        </div>
      );
    }

    if (!codeVerified) {
      return (
        <form
          onSubmit={handleCodeSubmit}
          className="space-y-5 rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/5 to-transparent p-6 md:p-8"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
              <LockKeyhole className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold text-foreground">Código do dia</h2>
              <p className="text-xs text-muted-foreground">
                Informe o código fornecido pelo organizador do evento.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="daily_code">Código</Label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="daily_code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="pl-9 h-12 text-base font-mono tracking-[0.3em] uppercase"
                autoComplete="off"
                autoFocus
                placeholder="XXXXXX"
              />
            </div>
          </div>

          {codeError && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{codeError}</span>
            </div>
          )}

          <Button type="submit" disabled={checkingCode || !code.trim()} className="w-full h-12 text-base gap-2">
            {checkingCode ? (
              <><Loader2 className="w-4 h-4 animate-spin" />Verificando…</>
            ) : (
              <>Continuar<ArrowRight className="w-4 h-4" /></>
            )}
          </Button>
        </form>
      );
    }

    return (
      <form onSubmit={handleLogin} className="space-y-6 rounded-2xl border border-border bg-card p-6 md:p-8">
        <div className="text-center space-y-1">
          <h2 className="text-xl font-bold text-foreground">Acesse o MaestroIA</h2>
          <p className="text-sm text-muted-foreground">Entre com seu e-mail e senha</p>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login_email">E-mail</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                id="login_email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                autoComplete="email"
                autoFocus
                className="pl-9 h-11"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login_password">Senha</Label>
            <PasswordInput
              id="login_password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleForgotPassword}
            className="text-sm text-primary hover:text-primary/80 transition-colors font-medium"
          >
            Esqueci minha senha
          </button>
        </div>

        {loginError && (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{loginError}</span>
          </div>
        )}

        <Button type="submit" disabled={loginLoading || !email.trim() || !password} className="w-full h-12 text-base gap-2">
          {loginLoading ? (
            <><Loader2 className="w-4 h-4 animate-spin" />Entrando…</>
          ) : (
            <>Entrar<ArrowRight className="w-4 h-4" /></>
          )}
        </Button>
      </form>
    );
  };

  return (
    <div className="maestro-theme dark min-h-screen bg-background text-foreground flex items-center justify-center">
      <div className="w-full max-w-md mx-auto px-5 py-10">
        <header className="flex flex-col items-center text-center mb-10">
          <img src={maestroLogo} alt="MaestroIA" className="h-10 w-auto object-contain" />
        </header>

        {renderBody()}
      </div>
    </div>
  );
}

const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function PasswordInputInner(props, ref) {
    const [show, setShow] = useState(false);
    return (
      <div className="relative">
        <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input ref={ref} {...props} type={show ? 'text' : 'password'} className={`pl-9 pr-10 h-11 ${props.className ?? ''}`} />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setShow((v) => !v)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    );
  },
);
