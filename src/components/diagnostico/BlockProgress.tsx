import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { BlocoPergunta } from "@/data/diagnosticos";
import { Check } from "lucide-react";

interface BlockProgressProps {
  blocos: BlocoPergunta[];
  blocoAtualIndex: number;
  blocosCompletos: Set<string>;
}

export function BlockProgress({ blocos, blocoAtualIndex, blocosCompletos }: BlockProgressProps) {
  return (
    <div className="space-y-4">
      {/* Blocos visuais */}
      <div className="flex items-center justify-center gap-1.5">
        {blocos.map((bloco, index) => {
          const isCompleto = blocosCompletos.has(bloco.id);
          const isAtual = index === blocoAtualIndex;
          const isFuturo = index > blocoAtualIndex;

          return (
            <motion.div
              key={bloco.id}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: index * 0.03 }}
              className="relative group"
            >
              <div
                className={cn(
                  "w-8 h-2 rounded-full transition-all duration-300",
                  isCompleto && "bg-[#93000E]",
                  isAtual && "bg-[#93000E] animate-pulse",
                  isFuturo && "bg-muted"
                )}
              />

              {/* Tooltip */}
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-lg whitespace-nowrap">
                  <p className="text-xs font-medium">{bloco.titulo}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {bloco.perguntas.length} perguntas
                  </p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Progresso geral */}
      <div className="flex items-center justify-center gap-3 text-xs text-muted-foreground">
        <span>Bloco {blocoAtualIndex + 1} de {blocos.length}</span>
        <span className="text-muted-foreground/50">·</span>
        <span className="flex items-center gap-1">
          <Check className="w-3 h-3 text-[#93000E]" />
          {blocosCompletos.size} concluídos
        </span>
      </div>
    </div>
  );
}
