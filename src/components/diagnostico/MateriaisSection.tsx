import { useState } from "react";
import { motion } from "framer-motion";
import { Check, Upload, FileText, AlertCircle, Eye, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { downloadStorageFile } from "@/lib/storage-url";
import { toast } from "sonner";
import { MaterialUploadDialog } from "./MaterialUploadDialog";

export interface MaterialSolicitado {
  id: string;
  categoria: string;
  nome: string;
  descricao?: string;
  obrigatorio: boolean;
}

export type MaterialStatus =
  | { type: "pending" }
  | { type: "uploaded"; fileUrl: string; fileName?: string }
  | { type: "not_available" };

export interface MaterialEnviado {
  materialId: string;
  fileUrl: string;
  fileName?: string;
}

interface MateriaisSectionProps {
  materiais: MaterialSolicitado[];
  materialStatuses: Map<string, MaterialStatus>;
  sessionId: string;
  companyId: string;
  onUploadSuccess: (materialId: string, fileUrl: string) => void;
  onMarkNotAvailable: (materialId: string) => void;
  onUnmarkNotAvailable: (materialId: string) => void;
  onContinue: () => void;
}

export const MateriaisSection = ({
  materiais,
  materialStatuses,
  sessionId,
  companyId,
  onUploadSuccess,
  onMarkNotAvailable,
  onUnmarkNotAvailable,
  onContinue,
}: MateriaisSectionProps) => {
  const [selectedMaterial, setSelectedMaterial] = useState<MaterialSolicitado | null>(null);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);

  // Agrupar por categoria
  const materiaisPorCategoria = materiais.reduce((acc, material) => {
    if (!acc[material.categoria]) {
      acc[material.categoria] = [];
    }
    acc[material.categoria].push(material);
    return acc;
  }, {} as Record<string, MaterialSolicitado[]>);

  const totalMateriais = materiais.length;
  const resolvedCount = materiais.filter(m => {
    const status = materialStatuses.get(m.id);
    return status && status.type !== "pending";
  }).length;
  const allResolved = resolvedCount === totalMateriais;
  const progressoPercentual = totalMateriais > 0 ? Math.round((resolvedCount / totalMateriais) * 100) : 0;

  const getStatus = (materialId: string): MaterialStatus => {
    return materialStatuses.get(materialId) || { type: "pending" };
  };

  const handleUploadClick = (material: MaterialSolicitado) => {
    setSelectedMaterial(material);
    setUploadDialogOpen(true);
  };

  const handleViewFile = async (fileUrl: string) => {
    const ok = await downloadStorageFile(fileUrl);
    if (!ok) toast.error("Não foi possível abrir o arquivo.");
  };

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-2xl mx-auto"
      >
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-violet-500/20 mb-4">
            <FileText className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Materiais para Validação</h2>
          <p className="text-muted-foreground max-w-md mx-auto">
            Para cada documento abaixo, envie o arquivo ou marque que não possui.
          </p>
        </div>

        {/* Progresso */}
        <div className="bg-card border border-border rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Progresso</span>
            <span className="text-sm text-muted-foreground">
              {resolvedCount}/{totalMateriais} documentos respondidos
            </span>
          </div>
          <div className="relative h-2 bg-secondary rounded-full overflow-hidden">
            <motion.div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary to-violet-500 rounded-full"
              initial={{ width: 0 }}
              animate={{ width: `${progressoPercentual}%` }}
              transition={{ type: "spring", stiffness: 100, damping: 20 }}
            />
          </div>
        </div>

        {/* Aviso */}
        <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl mb-6">
          <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
          <div className="text-sm">
            <p className="font-medium text-amber-500 mb-1">Importante</p>
            <p className="text-muted-foreground">
              Os materiais servem para aprofundar e validar suas respostas. Para cada item, envie o documento ou marque que não possui.
            </p>
          </div>
        </div>

        {/* Lista de materiais por categoria */}
        <div className="space-y-6">
          {Object.entries(materiaisPorCategoria).map(([categoria, materiaisCategoria], catIndex) => (
            <motion.div
              key={categoria}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: catIndex * 0.1 }}
            >
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                <span className="w-6 h-6 rounded-md bg-primary/20 text-primary text-xs flex items-center justify-center">
                  {catIndex + 1}
                </span>
                {categoria}
              </h3>
              <div className="space-y-2">
                {materiaisCategoria.map((material) => {
                  const status = getStatus(material.id);

                  return (
                    <div
                      key={material.id}
                      className={cn(
                        "w-full p-4 rounded-xl border transition-all",
                        status.type === "uploaded"
                          ? "bg-[#686868]/10 border-[#686868]/30"
                          : status.type === "not_available"
                            ? "bg-muted/50 border-border opacity-75"
                            : "bg-card border-border"
                      )}
                    >
                      <div className="flex items-start gap-3">
                        {/* Status icon */}
                        <div className={cn(
                          "w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5",
                          status.type === "uploaded"
                            ? "bg-[#686868] text-white"
                            : status.type === "not_available"
                              ? "bg-muted-foreground/30 text-muted-foreground"
                              : "bg-secondary text-muted-foreground"
                        )}>
                          {status.type === "uploaded" ? (
                            <Check className="w-4 h-4" />
                          ) : status.type === "not_available" ? (
                            <Ban className="w-3.5 h-3.5" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <span className={cn(
                            "font-medium text-sm",
                            status.type === "uploaded" && "text-muted-foreground",
                            status.type === "not_available" && "line-through text-muted-foreground"
                          )}>
                            {material.nome}
                          </span>
                          {material.descricao && (
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {material.descricao}
                            </p>
                          )}

                          {/* Actions row */}
                          <div className="flex items-center gap-4 mt-3">
                            {status.type === "uploaded" ? (
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={() => handleViewFile((status as Extract<MaterialStatus, {type: "uploaded"}>).fileUrl)}
                                >
                                  <Eye className="w-3 h-3" />
                                  Ver arquivo
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  onClick={() => handleUploadClick(material)}
                                >
                                  <Upload className="w-3 h-3" />
                                  Substituir
                                </Button>
                              </div>
                            ) : status.type === "not_available" ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs gap-1"
                                onClick={() => handleUploadClick(material)}
                              >
                                <Upload className="w-3 h-3" />
                                Enviar mesmo assim
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs gap-1"
                                onClick={() => handleUploadClick(material)}
                              >
                                <Upload className="w-3 h-3" />
                                Enviar arquivo
                              </Button>
                            )}

                            {/* Checkbox "não possuo" */}
                            {status.type !== "uploaded" && (
                              <label className="flex items-center gap-2 cursor-pointer">
                                <Checkbox
                                  checked={status.type === "not_available"}
                                  onCheckedChange={(checked) => {
                                    if (checked) {
                                      onMarkNotAvailable(material.id);
                                    } else {
                                      onUnmarkNotAvailable(material.id);
                                    }
                                  }}
                                />
                                <span className="text-xs text-muted-foreground">Não possuo</span>
                              </label>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-8 pt-6 border-t border-border">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            {!allResolved && (
              <p className="text-xs text-muted-foreground text-center sm:text-left">
                Responda todos os itens (envie ou marque "não possuo") para concluir.
              </p>
            )}
            {allResolved && (
              <p className="text-xs text-muted-foreground font-medium text-center sm:text-left">
                ✓ Todos os documentos foram respondidos.
              </p>
            )}
            <Button
              onClick={onContinue}
              disabled={!allResolved}
              className="min-w-[160px]"
            >
              Concluir Insight 360°
            </Button>
          </div>
        </div>
      </motion.div>

      {/* Upload Dialog */}
      <MaterialUploadDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        material={selectedMaterial}
        sessionId={sessionId}
        companyId={companyId}
        onUploadSuccess={onUploadSuccess}
      />
    </>
  );
};
