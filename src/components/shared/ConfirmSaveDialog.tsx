import { Loader2, AlertTriangle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Popup de confirmação antes de salvar alterações em dados compartilhados
// (cliente / membro / contato / empresa). Lembra o usuário de que a mudança
// vai propagar via fonte única de verdade pros 4 produtos (Vanguard, Match,
// Core, Maestro) — o useSharedDataSync invalida os caches em tempo real
// assim que a mutation completa.

export type ConfirmEntityType =
  | "cliente"
  | "membro"
  | "contato"
  | "perfil"
  | "usuário"
  | "empresa";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entityType: ConfirmEntityType;
  /** Nome do cliente/membro/empresa que tá sendo editado (mostrado no corpo). */
  entityName?: string | null;
  /** Lista opcional de campos alterados, pra reforçar o que vai mudar. */
  changedFields?: string[];
  onConfirm: () => void | Promise<void>;
  saving?: boolean;
  /** Tema do portal (ex.: "core-theme dark hub-drawer" no Hub) — o AlertDialog renderiza no body, fora do shell. */
  dialogClassName?: string;
}

const ARTICLE: Record<ConfirmEntityType, string> = {
  cliente: "do cliente",
  membro: "do membro",
  contato: "do contato",
  perfil: "do perfil",
  usuário: "do usuário",
  empresa: "da empresa",
};

const SUBJECT_PRONOUN: Record<ConfirmEntityType, string> = {
  cliente: "o cliente",
  membro: "o membro",
  contato: "o contato",
  perfil: "o perfil",
  usuário: "o usuário",
  empresa: "a empresa",
};

export function ConfirmSaveDialog({
  open,
  onOpenChange,
  entityType,
  entityName,
  changedFields,
  onConfirm,
  saving = false,
  dialogClassName,
}: Props) {
  const name = entityName?.trim() ? ` "${entityName.trim()}"` : "";
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className={dialogClassName}>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            Confirmar alterações
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 pt-2">
              <p>
                Você está prestes a salvar alterações nos dados{" "}
                {ARTICLE[entityType]}
                {name}.
              </p>
              <p>
                Essas mudanças serão refletidas{" "}
                <strong>imediatamente em todos os lugares</strong> onde{" "}
                {SUBJECT_PRONOUN[entityType]} está ativo (Vanguard, Match, Core,
                Maestro).
              </p>
              <p className="text-sm">
                Confirme se está tudo correto antes de prosseguir.
              </p>
              {changedFields && changedFields.length > 0 && (
                <div className="rounded-md bg-muted/40 p-3 mt-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
                    Campos alterados
                  </p>
                  <ul className="text-xs list-disc list-inside space-y-0.5">
                    {changedFields.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              void onConfirm();
            }}
            disabled={saving}
            className="bg-[#93000E] hover:bg-[#7a000b]"
          >
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Confirmar e salvar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
