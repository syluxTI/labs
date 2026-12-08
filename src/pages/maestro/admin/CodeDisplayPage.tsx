import { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { Navigate } from 'react-router-dom';
import { Loader2, RefreshCw } from 'lucide-react';

const CODE_WINDOW_SECONDS = 300; // must match edge function

async function generateTOTP(secret: string, windowIndex: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const data = enc.encode(String(windowIndex));
  const sig = await crypto.subtle.sign('HMAC', key, data);
  const arr = new Uint8Array(sig);
  const num = ((arr[0] << 24) | (arr[1] << 16) | (arr[2] << 8) | arr[3]) >>> 0;
  return String(num % 1_000_000).padStart(6, '0');
}

export default function CodeDisplayPage() {
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const [code, setCode] = useState('------');
  const [secondsLeft, setSecondsLeft] = useState(0);

  const { data: config, isLoading: configLoading } = useQuery({
    queryKey: ['maestro-event-config'],
    queryFn: async () => {
      const { data, error } = await maestroClient
        .from('event_config')
        .select('*')
        .limit(1)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: isMaestroAdmin,
  });

  const refreshCode = useCallback(async () => {
    if (!config?.code_secret) return;
    const now = Math.floor(Date.now() / 1000);
    const windowIndex = Math.floor(now / CODE_WINDOW_SECONDS);
    const newCode = await generateTOTP(config.code_secret, windowIndex);
    setCode(newCode);
    setSecondsLeft(CODE_WINDOW_SECONDS - (now % CODE_WINDOW_SECONDS));
  }, [config?.code_secret]);

  useEffect(() => {
    refreshCode();
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          refreshCode();
          return CODE_WINDOW_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [refreshCode]);

  if (roleLoading || configLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black">
        <Loader2 className="w-16 h-16 animate-spin text-white" />
      </div>
    );
  }

  if (!isMaestroAdmin) {
    return <Navigate to="/maestro" replace />;
  }

  if (!config) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-black text-white">
        <div className="text-center space-y-4">
          <p className="text-2xl">Nenhum evento configurado</p>
          <p className="text-muted-foreground">Crie um registro na tabela maestro.event_config</p>
        </div>
      </div>
    );
  }

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-black text-white select-none">
      {/* Venue name */}
      <p className="text-xl tracking-widest uppercase text-white/50 mb-2">
        {config.venue_name || 'MaestroIA'}
      </p>

      {/* Day */}
      <p className="text-3xl font-semibold mb-12">
        Dia {config.active_day}
      </p>

      {/* Code */}
      <div className="flex gap-4 mb-8">
        {code.split('').map((digit, i) => (
          <div
            key={i}
            className="w-24 h-32 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center"
          >
            <span className="text-7xl font-mono font-bold">{digit}</span>
          </div>
        ))}
      </div>

      {/* Timer */}
      <div className="flex items-center gap-2 text-white/50 text-lg">
        <RefreshCw className="w-5 h-5" />
        <span>
          Proximo codigo em {minutes}:{String(seconds).padStart(2, '0')}
        </span>
      </div>

      {/* Instruction */}
      <p className="mt-12 text-white/30 text-sm">
        Digite este codigo no app para fazer check-in
      </p>
    </div>
  );
}
