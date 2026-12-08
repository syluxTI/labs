import { useParams, useSearchParams } from "react-router-dom";
import { useState } from "react";
import {
  useParticipants,
  useInviteLeader,
  useRemoveLeader,
} from "@/hooks/core/useParticipants";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Mail,
  Target,
  Trash2,
  UserPlus,
  Users,
  Loader2,
} from "lucide-react";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";

/**
 * `embedded` = true when this page is rendered inside an Imersão dialog
 * instead of as a standalone route. In embedded mode we hide the back
 * button, drop the outer width cap, and force view-only (no invite/remove).
 */
export default function LideresPage({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const { engagementId } = useParams<{ engagementId: string }>();
  const [searchParams] = useSearchParams();
  const viewOnly = embedded || searchParams.get("view") === "1";
  const { isStaff, isOwner } = useCoreRole();
  const { data: engagement } = useEngagement(engagementId);
  const { data: participants, isLoading } = useParticipants(engagementId);
  const invite = useInviteLeader();
  const remove = useRemoveLeader();

  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [cargo, setCargo] = useState("");

  const canManage = !viewOnly && (isOwner || isStaff);
  const activeLeaders = (participants ?? []).filter((p) => p.active);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!engagementId) return;
    // Pilar is attributed post-Priorização; invite always sends null.
    await invite.mutateAsync({
      engagement_id: engagementId,
      email: email.trim().toLowerCase(),
      full_name: fullName.trim(),
      pilar_responsavel: null,
      cargo: cargo.trim() || undefined,
    });
    setOpen(false);
    setFullName("");
    setEmail("");
    setCargo("");
  }

  const intro =
    "Convide os responsáveis pelos pilares do seu negócio. Cada líder recebe um e-mail para criar a senha e acessar a plataforma.";

  const inviteDialog = canManage ? (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="h-4 w-4" /> Convidar líder
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convidar líder</DialogTitle>
          <DialogDescription>
            O líder receberá um email com link para definir sua senha.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={handleInvite}
          className="space-y-4 pt-2"
          id="invite-form"
        >
          <div className="space-y-2">
            <Label htmlFor="fullName">Nome completo</Label>
            <Input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cargo">Cargo (opcional)</Label>
            <Input
              id="cargo"
              value={cargo}
              onChange={(e) => setCargo(e.target.value)}
              placeholder="Ex.: Gerente Comercial"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            O pilar deste líder será atribuído depois da Priorização,
            pelo dono.
          </p>
        </form>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            type="button"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="invite-form"
            disabled={invite.isPending}
          >
            {invite.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Mail className="h-4 w-4 mr-2" />
            )}
            Enviar convite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ) : null;

  return (
    <div className={embedded ? "space-y-5" : "max-w-4xl space-y-6"}>
      {embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="max-w-2xl text-sm text-muted-foreground">{intro}</p>
          {inviteDialog}
        </div>
      ) : (
        <CorePageHeader
          fase="imersao"
          back={{
            to: `/core/engagements/${engagementId}/imersao`,
            label: "Imersão",
          }}
          title="Líderes do time"
          description={intro}
          actions={inviteDialog}
        />
      )}

      <CorePanel
        icon={Users}
        title={
          <>
            Líderes ativos
            <span className="text-sm font-normal tabular-nums text-muted-foreground">
              ({activeLeaders.length})
            </span>
          </>
        }
        description={engagement?.company_name ?? "Sua empresa"}
      >
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : activeLeaders.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Nenhum líder convidado ainda.
              {canManage ? " Use o botão acima para começar." : ""}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {activeLeaders.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {p.full_name ?? p.email}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {p.email} {p.cargo ? `· ${p.cargo}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {(p.pilar_responsavel ?? []).map((pp) => (
                      <Chip key={pp} tone="yellow">
                        <Target className="h-3 w-3" />
                        {PILAR_LABELS[pp as Pilar]}
                      </Chip>
                    ))}
                    {canManage ? (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Remover líder"
                          >
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remover líder?</AlertDialogTitle>
                            <AlertDialogDescription>
                              O líder perderá acesso a este engagement. A conta
                              dele continua existente na plataforma.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() =>
                                remove.mutate({
                                  participantId: p.id,
                                  engagementId: engagementId!,
                                })
                              }
                            >
                              Remover
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
      </CorePanel>
    </div>
  );
}
