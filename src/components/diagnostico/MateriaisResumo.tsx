import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Ban, FileText, ChevronDown, ChevronUp, Eye, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { downloadStorageFile } from "@/lib/storage-url";
import { toast } from "sonner";
import { MaterialSolicitado, MaterialStatus } from "./MateriaisSection";

interface MateriaisResumoProps {
  materiais: MaterialSolicitado[];
  materialStatuses: Map<string, MaterialStatus>;
}

export const MateriaisResumo = ({ materiais, materialStatuses }: MateriaisResumoProps) => {
  const [expanded, setExpanded] = useState(false);

  if (materiais.length === 0) return null;

  const resolvedCount = materiais.filter(m => {
    const s = materialStatuses.get(m.id);
    return s && s.type !== "pending";
  }).length;

  const uploadedCount = materiais.filter(m => materialStatuses.get(m.id)?.type === "uploaded").length;
  const notAvailableCount = materiais.filter(m => materialStatuses.get(m.id)?.type === "not_available").length;

  const getStatus = (id: string): MaterialStatus => materialStatuses.get(id) || { type: "pending" };

  // Group by categoria
  const byCategoria = materiais.reduce((acc, m) => {
    if (!acc[m.categoria]) acc[m.categoria] = [];
    acc[m.categoria].push(m);
    return acc;
  }, {} as Record<string, MaterialSolicitado[]>);

  return (
    <div className="w-full max-w-xl mx-auto mb-4">
      <button
        onClick={() => setExpanded(!expanded)}
        className={cn(
          "w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border transition-all text-left",
          "bg-card hover:bg-accent/50 border-border"
        )}
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <FileText className="w-4 h-4 text-primary" />
          </div>
          <div>
            <span className="text-sm font-medium">Documentos de Validação</span>
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
              {uploadedCount > 0 && (
                <span className="flex items-center gap-1">
                  <Check className="w-3 h-3 text-muted-foreground" />
                  {uploadedCount} enviado{uploadedCount !== 1 ? "s" : ""}
                </span>
              )}
              {notAvailableCount > 0 && (
                <span className="flex items-center gap-1">
                  <Ban className="w-3 h-3 text-muted-foreground" />
                  {notAvailableCount} não possui
                </span>
              )}
              {resolvedCount < materiais.length && (
                <span className="flex items-center gap-1">
                  <Upload className="w-3 h-3 text-amber-500" />
                  {materiais.length - resolvedCount} pendente{materiais.length - resolvedCount !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />
        )}
      </button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-2 space-y-4">
              {Object.entries(byCategoria).map(([categoria, items]) => (
                <div key={categoria}>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                    {categoria}
                  </h4>
                  <div className="space-y-1">
                    {items.map((material) => {
                      const status = getStatus(material.id);
                      return (
                        <div
                          key={material.id}
                          className={cn(
                            "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm",
                            status.type === "uploaded" && "bg-[#686868]/10",
                            status.type === "not_available" && "bg-muted/50 opacity-75",
                            status.type === "pending" && "bg-amber-500/5"
                          )}
                        >
                          <div className={cn(
                            "w-5 h-5 rounded flex items-center justify-center flex-shrink-0",
                            status.type === "uploaded" ? "bg-[#686868] text-white" :
                            status.type === "not_available" ? "bg-muted-foreground/30 text-muted-foreground" :
                            "bg-amber-500/20 text-amber-500"
                          )}>
                            {status.type === "uploaded" ? <Check className="w-3 h-3" /> :
                             status.type === "not_available" ? <Ban className="w-3 h-3" /> :
                             <Upload className="w-3 h-3" />}
                          </div>
                          <span className={cn(
                            "flex-1 truncate",
                            status.type === "not_available" && "line-through text-muted-foreground",
                            status.type === "uploaded" && "text-muted-foreground"
                          )}>
                            {material.nome}
                          </span>
                          {status.type === "uploaded" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-xs gap-1 px-2"
                              onClick={async (e) => {
                                e.stopPropagation();
                                const ok = await downloadStorageFile((status as Extract<MaterialStatus, {type: "uploaded"}>).fileUrl);
                                if (!ok) toast.error("Não foi possível abrir o arquivo.");
                              }}
                            >
                              <Eye className="w-3 h-3" />
                              Ver
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
