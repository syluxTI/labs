import { CheckCircle2 } from 'lucide-react';

export function CompletedActivityCard() {
  return (
    <div className="m-6 rounded-lg border-2 border-emerald-500/40 bg-emerald-500/5 px-4 py-3">
      <div className="flex items-start gap-3">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-emerald-500/15 text-emerald-500 shrink-0">
          <CheckCircle2 className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-500">
            Exercício concluído
          </p>
          <p className="font-semibold text-foreground leading-tight">
            Você já enviou este exercício
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Sua resposta está registrada abaixo, somente para leitura, e já alimenta as próximas
            atividades. Este exercício está fechado para novos envios.
          </p>
        </div>
      </div>
    </div>
  );
}
