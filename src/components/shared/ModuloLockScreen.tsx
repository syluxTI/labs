import { Lock } from "lucide-react";

interface Props {
  title?: string;
  description?: string;
}

export function ModuloLockScreen({
  title = "Módulo bloqueado",
  description = "Este módulo será liberado após a devolutiva do Planejamento Estratégico.",
}: Props) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center animate-fade-in">
      <div className="w-20 h-20 rounded-2xl bg-muted flex items-center justify-center mb-6">
        <Lock className="w-10 h-10 text-muted-foreground" />
      </div>
      <h2 className="text-xl font-semibold mb-2">{title}</h2>
      <p className="text-muted-foreground max-w-md">{description}</p>
    </div>
  );
}
