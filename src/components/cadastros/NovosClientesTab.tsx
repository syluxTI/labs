import { useMemo, useState } from "react";
import { Trash2, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useContactsIntake,
  useValidateIntake,
  intakeProgram,
  intakeCsResponsavel,
  type ContactIntakeRow,
} from "@/hooks/useContactsIntake";

// Tab "Novos Clientes" em /vanguard/cadastros — staged do BRL Mail.
// CS revisa o contato e pode descartá-lo. Conversão em empresa/conta foi
// removida desta tela.

function cfStr(cf: Record<string, unknown>, key: string): string {
  const v = cf?.[key];
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

export function NovosClientesTab() {
  const intake = useContactsIntake();
  const validate = useValidateIntake();
  const [search, setSearch] = useState("");
  const [openDiscard, setOpenDiscard] = useState<ContactIntakeRow | null>(null);

  const filtered = useMemo(() => {
    const rows = intake.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [
        r.email,
        r.name ?? "",
        r.last_name ?? "",
        r.company_text ?? "",
        intakeProgram(r) ?? "",
        intakeCsResponsavel(r) ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [intake.data, search]);

  return (
    <div className="space-y-3">
      <Input
        placeholder="Buscar por nome, email, empresa ou CS..."
        className="max-w-md"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <Card>
        <CardContent className="p-0">
          {intake.isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground text-center">
              {search
                ? "Nenhum contato bate com a busca."
                : "Nenhum novo cliente aguardando revisão."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Contato</TableHead>
                  <TableHead>Empresa (do BRL Mail)</TableHead>
                  <TableHead>Programa</TableHead>
                  <TableHead>CS responsável</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const program = intakeProgram(r);
                  const cs = intakeCsResponsavel(r);
                  return (
                    <TableRow
                      key={r.id}
                      className="bg-yellow-50/60 hover:bg-yellow-50 dark:bg-yellow-950/20 dark:hover:bg-yellow-950/30"
                    >
                      <TableCell>
                        <p className="text-sm font-medium">
                          {[r.name, r.last_name].filter(Boolean).join(" ") || "(sem nome)"}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{r.email}</p>
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.company_text ?? cfStr(r.custom_fields, "nome_da_empresa") ?? (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {program ? (
                          <Badge variant="outline">{program}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {cs ?? <span className="text-xs text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1.5 flex-wrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setOpenDiscard(r)}
                            disabled={validate.isPending}
                            className="gap-1.5 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Descartar
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {openDiscard && (
        <DiscardDialog
          intake={openDiscard}
          onClose={() => setOpenDiscard(null)}
          onConfirm={async (note) => {
            await validate.mutateAsync({
              intake_id: openDiscard.id,
              mode: "discard",
              discard_note: note,
            });
            setOpenDiscard(null);
          }}
          loading={validate.isPending}
        />
      )}
    </div>
  );
}

// ============================================================================
// Dialog: descartar
// ============================================================================

function DiscardDialog({
  intake,
  onClose,
  onConfirm,
  loading,
}: {
  intake: ContactIntakeRow;
  onClose: () => void;
  onConfirm: (note: string) => void;
  loading: boolean;
}) {
  const [note, setNote] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Descartar contato?</DialogTitle>
          <DialogDescription>
            <strong>{intake.email}</strong> sai da lista de Novos Clientes. Nenhuma conta é criada.
            Pode ser reativado depois alterando manualmente a row em <code>contacts_intake_pending</code>.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2">
          <Label htmlFor="d_note">Motivo (opcional)</Label>
          <Textarea
            id="d_note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ex.: contato duplicado, já cadastrado em outra empresa…"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            onClick={() => onConfirm(note.trim())}
            disabled={loading}
          >
            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Descartar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
