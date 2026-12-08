import { useState, useEffect, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator } from '@/components/ui/input-otp';
import { MapPin, Loader2, KeyRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useMaestroAccess } from '@/hooks/maestro/useMaestroAccess';

interface CheckInDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dayNumber: number;
  dayTitle: string;
}

type Step = 'geo-loading' | 'geo-error' | 'success' | 'error';

export function CheckInDialog({ open, onOpenChange, dayNumber, dayTitle }: CheckInDialogProps) {
  const { checkinWithGeo, checkinWithCode, isCheckinLoading } = useMaestroAccess();
  const [step, setStep] = useState<Step>('geo-loading');
  const [code, setCode] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const attemptedRef = useRef(false);

  const handleReset = () => {
    setStep('geo-loading');
    setCode('');
    setErrorMessage('');
    attemptedRef.current = false;
  };

  const handleOpenChange = (value: boolean) => {
    if (!value) handleReset();
    onOpenChange(value);
  };

  // Auto-attempt GPS as soon as the dialog opens
  useEffect(() => {
    if (!open || attemptedRef.current) return;
    attemptedRef.current = true;

    (async () => {
      setStep('geo-loading');
      try {
        await checkinWithGeo(dayNumber);
        setStep('success');
        setTimeout(() => handleOpenChange(false), 1500);
      } catch (err: unknown) {
        if (err instanceof GeolocationPositionError) {
          setErrorMessage(
            err.code === err.PERMISSION_DENIED
              ? 'Permissao de localizacao negada.'
              : 'Nao foi possivel obter sua localizacao.',
          );
        } else if (err instanceof Error) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('Erro ao verificar localizacao.');
        }
        setStep('geo-error');
      }
    })();
  }, [open]);

  const handleCodeSubmit = async () => {
    if (code.length !== 6) return;
    try {
      await checkinWithCode(dayNumber, code);
      setStep('success');
      setTimeout(() => handleOpenChange(false), 1500);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Codigo invalido ou expirado.');
      setStep('error');
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Check-in — Dia {dayNumber}</DialogTitle>
          <DialogDescription>{dayTitle}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-6 py-4">
          {/* ── GPS loading (auto-triggered on open) ──────────── */}
          {step === 'geo-loading' && (
            <>
              <Loader2 className="w-12 h-12 text-primary animate-spin" />
              <p className="text-center text-sm text-muted-foreground">
                Verificando sua localizacao...
              </p>
            </>
          )}

          {/* ── GPS failed → code fallback ────────────────────── */}
          {step === 'geo-error' && (
            <>
              <AlertCircle className="w-10 h-10 text-destructive" />
              <p className="text-center text-sm text-destructive">
                {errorMessage}
              </p>
              <div className="w-full border-t pt-4">
                <p className="text-center text-sm text-muted-foreground mb-4">
                  Digite o codigo de 6 digitos exibido no telao do evento:
                </p>
                <CodeInput
                  code={code}
                  setCode={setCode}
                  onSubmit={handleCodeSubmit}
                  isLoading={isCheckinLoading}
                />
              </div>
            </>
          )}

          {/* ── Success ───────────────────────────────────────── */}
          {step === 'success' && (
            <>
              <CheckCircle2 className="w-12 h-12 text-green-500" />
              <p className="text-center text-sm font-medium text-green-600">
                Check-in realizado! Conteudo desbloqueado.
              </p>
            </>
          )}

          {/* ── Code error ────────────────────────────────────── */}
          {step === 'error' && (
            <>
              <AlertCircle className="w-12 h-12 text-destructive" />
              <p className="text-center text-sm text-destructive">
                {errorMessage}
              </p>
              <Button
                variant="outline"
                onClick={() => {
                  setCode('');
                  setErrorMessage('');
                  setStep('geo-error');
                }}
              >
                Tentar novamente
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CodeInput({
  code,
  setCode,
  onSubmit,
  isLoading,
}: {
  code: string;
  setCode: (v: string) => void;
  onSubmit: () => void;
  isLoading: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      <InputOTP
        maxLength={6}
        value={code}
        onChange={setCode}
        onComplete={onSubmit}
      >
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <Button
        onClick={onSubmit}
        disabled={code.length !== 6 || isLoading}
        className="w-full gap-2"
      >
        {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
        Verificar codigo
      </Button>
    </div>
  );
}
