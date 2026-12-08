import { useMemo, useState } from "react";
import { Plus, Trash2, Pencil, Star, Image as ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  useAllBanners,
  useUpsertBanner,
  useDeleteBanner,
  useAllFeaturedCompanies,
  useUpsertFeatured,
  useDeleteFeatured,
  useMatchProfiles,
  type MatchBanner,
  type FeaturedCompany,
} from "@/hooks/match";

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  // YYYY-MM-DDTHH:mm format for datetime-local
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return d.toISOString();
}

function dateLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isLive(starts_at: string, ends_at: string | null, active: boolean) {
  if (!active) return false;
  const now = Date.now();
  if (new Date(starts_at).getTime() > now) return false;
  if (ends_at && new Date(ends_at).getTime() < now) return false;
  return true;
}

export function HomeContentTab({ canEdit }: { canEdit: boolean }) {
  if (!canEdit) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Você não tem permissão para editar o conteúdo da Home do cliente.
        </CardContent>
      </Card>
    );
  }
  return (
    <Tabs defaultValue="banners">
      <TabsList>
        <TabsTrigger value="banners" className="gap-1.5">
          <ImageIcon className="w-3.5 h-3.5" /> Banners
        </TabsTrigger>
        <TabsTrigger value="featured" className="gap-1.5">
          <Star className="w-3.5 h-3.5" /> Empresas em destaque
        </TabsTrigger>
      </TabsList>

      <TabsContent value="banners" className="mt-4">
        <BannersAdmin />
      </TabsContent>
      <TabsContent value="featured" className="mt-4">
        <FeaturedAdmin />
      </TabsContent>
    </Tabs>
  );
}

// ============================================================================
// Banners
// ============================================================================

function BannersAdmin() {
  const { data: banners = [], isLoading } = useAllBanners();
  const upsert = useUpsertBanner();
  const del = useDeleteBanner();
  const [editing, setEditing] = useState<Partial<MatchBanner> | null>(null);
  const [open, setOpen] = useState(false);

  const startCreate = () => {
    const now = new Date();
    const end = new Date(now);
    end.setDate(end.getDate() + 30);
    setEditing({
      title: "",
      description: "",
      image_url: "",
      cta_label: "Saber mais",
      cta_url: "",
      starts_at: now.toISOString(),
      ends_at: end.toISOString(),
      sort_order: 0,
      active: true,
    });
    setOpen(true);
  };

  const startEdit = (b: MatchBanner) => {
    setEditing({ ...b });
    setOpen(true);
  };

  const save = () => {
    if (!editing?.title?.trim() || !editing.starts_at) return;
    upsert.mutate(editing as MatchBanner, {
      onSuccess: () => {
        setOpen(false);
        setEditing(null);
      },
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">Banners da home do cliente</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Agendados por data. Vários banners vigentes rotacionam no card lateral.
          </p>
        </div>
        <Button size="sm" onClick={startCreate} className="bg-[var(--match-navy,#183870)]">
          <Plus className="w-4 h-4 mr-1.5" /> Novo banner
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : banners.length === 0 ? (
          <div className="text-center py-8 text-sm text-muted-foreground">
            Nenhum banner criado ainda.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Título</TableHead>
                <TableHead>Janela</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-[120px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {banners.map((b) => (
                <TableRow key={b.id}>
                  <TableCell>
                    <div className="font-medium">{b.title}</div>
                    {b.description && (
                      <div className="text-xs text-muted-foreground truncate max-w-[280px]">
                        {b.description}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">
                    {dateLabel(b.starts_at)} →{" "}
                    {b.ends_at ? dateLabel(b.ends_at) : "sem fim"}
                  </TableCell>
                  <TableCell>
                    {isLive(b.starts_at, b.ends_at, b.active) ? (
                      <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-0">
                        Ao vivo
                      </Badge>
                    ) : !b.active ? (
                      <Badge variant="outline">Inativo</Badge>
                    ) : new Date(b.starts_at).getTime() > Date.now() ? (
                      <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-0">
                        Agendado
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Expirado
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => startEdit(b)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Remover banner "${b.title}"?`)) {
                          del.mutate(b.id);
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={(v) => { if (!v) setEditing(null); setOpen(v); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar banner" : "Novo banner"}</DialogTitle>
            <DialogDescription>
              Aparece no card lateral da Home do cliente durante a janela definida.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Título</Label>
                <Input
                  value={editing.title ?? ""}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Descrição</Label>
                <Textarea
                  value={editing.description ?? ""}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  rows={3}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>URL da imagem (opcional)</Label>
                <Input
                  value={editing.image_url ?? ""}
                  onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                  placeholder="https://…"
                  className="mt-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Texto do botão</Label>
                  <Input
                    value={editing.cta_label ?? "Saber mais"}
                    onChange={(e) => setEditing({ ...editing, cta_label: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Link do botão</Label>
                  <Input
                    value={editing.cta_url ?? ""}
                    onChange={(e) => setEditing({ ...editing, cta_url: e.target.value })}
                    placeholder="https://…"
                    className="mt-1"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Início</Label>
                  <Input
                    type="datetime-local"
                    value={toDateInput(editing.starts_at as string)}
                    onChange={(e) =>
                      setEditing({ ...editing, starts_at: fromDateInput(e.target.value) ?? undefined })
                    }
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Fim (opcional)</Label>
                  <Input
                    type="datetime-local"
                    value={toDateInput(editing.ends_at as string)}
                    onChange={(e) =>
                      setEditing({ ...editing, ends_at: fromDateInput(e.target.value) })
                    }
                    className="mt-1"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <Label>Ordem</Label>
                  <Input
                    type="number"
                    value={editing.sort_order ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, sort_order: Number(e.target.value) || 0 })
                    }
                    className="mt-1"
                  />
                </div>
                <div className="flex items-center justify-between rounded-md border border-border p-2.5">
                  <span className="text-sm font-medium">Ativo</span>
                  <Switch
                    checked={editing.active ?? true}
                    onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOpen(false); setEditing(null); }}>
              Cancelar
            </Button>
            <Button
              onClick={save}
              disabled={upsert.isPending || !editing?.title?.trim()}
              className="bg-[var(--match-navy,#183870)]"
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// ============================================================================
// Featured
// ============================================================================

function FeaturedAdmin() {
  const { data: featured = [], isLoading } = useAllFeaturedCompanies();
  const upsert = useUpsertFeatured();
  const del = useDeleteFeatured();
  const { data: profiles = [] } = useMatchProfiles({ staffMode: true });

  const companies = useMemo(
    () =>
      (profiles ?? [])
        .filter((p: any) => p?.company_id)
        .map((p: any) => ({
          id: p.company_id as string,
          name: p.display_name ?? p.company?.name ?? "Empresa",
        })),
    [profiles],
  );

  const companyName = (id: string) =>
    companies.find((c) => c.id === id)?.name ?? "Empresa";

  const [editing, setEditing] = useState<Partial<FeaturedCompany> | null>(null);
  const [open, setOpen] = useState(false);

  const startCreate = () => {
    const now = new Date();
    const end = new Date(now);
    end.setDate(end.getDate() + 30);
    setEditing({
      company_id: "",
      starts_at: now.toISOString(),
      ends_at: end.toISOString(),
      sort_order: 0,
      active: true,
      notes: "",
    });
    setOpen(true);
  };

  const startEdit = (f: FeaturedCompany) => {
    setEditing({ ...f });
    setOpen(true);
  };

  const save = () => {
    if (!editing?.company_id || !editing.starts_at) return;
    upsert.mutate(editing as FeaturedCompany, {
      onSuccess: () => {
        setOpen(false);
        setEditing(null);
      },
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="text-base">Empresas em destaque</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">
            Slot pago. Agende a janela e a empresa aparece em "Empresas Destaque"
            na home do cliente.
          </p>
        </div>
        <Button size="sm" onClick={startCreate} className="bg-[var(--match-navy,#183870)]">
          <Plus className="w-4 h-4 mr-1.5" /> Novo destaque
        </Button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="text-center py-8 text-sm text-muted-foreground">
            Nenhuma empresa em destaque agendada.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead>Janela</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Ordem</TableHead>
                <TableHead className="w-[120px] text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {featured.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="font-medium">{companyName(f.company_id)}</TableCell>
                  <TableCell className="text-xs">
                    {dateLabel(f.starts_at)} →{" "}
                    {f.ends_at ? dateLabel(f.ends_at) : "sem fim"}
                  </TableCell>
                  <TableCell>
                    {isLive(f.starts_at, f.ends_at, f.active) ? (
                      <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-0">
                        Ao vivo
                      </Badge>
                    ) : !f.active ? (
                      <Badge variant="outline">Inativo</Badge>
                    ) : new Date(f.starts_at).getTime() > Date.now() ? (
                      <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 border-0">
                        Agendado
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-muted-foreground">
                        Expirado
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-xs">{f.sort_order}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon" variant="ghost" onClick={() => startEdit(f)}>
                      <Pencil className="w-4 h-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        if (confirm(`Remover destaque de "${companyName(f.company_id)}"?`)) {
                          del.mutate(f.id);
                        }
                      }}
                    >
                      <Trash2 className="w-4 h-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={(v) => { if (!v) setEditing(null); setOpen(v); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Editar destaque" : "Novo destaque"}</DialogTitle>
            <DialogDescription>
              Defina qual empresa fica em destaque e por quanto tempo.
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Empresa</Label>
                <Select
                  value={editing.company_id ?? ""}
                  onValueChange={(v) => setEditing({ ...editing, company_id: v })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Selecione a empresa" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Início</Label>
                  <Input
                    type="datetime-local"
                    value={toDateInput(editing.starts_at as string)}
                    onChange={(e) =>
                      setEditing({ ...editing, starts_at: fromDateInput(e.target.value) ?? undefined })
                    }
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Fim (opcional)</Label>
                  <Input
                    type="datetime-local"
                    value={toDateInput(editing.ends_at as string)}
                    onChange={(e) =>
                      setEditing({ ...editing, ends_at: fromDateInput(e.target.value) })
                    }
                    className="mt-1"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <Label>Ordem</Label>
                  <Input
                    type="number"
                    value={editing.sort_order ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, sort_order: Number(e.target.value) || 0 })
                    }
                    className="mt-1"
                  />
                </div>
                <div className="flex items-center justify-between rounded-md border border-border p-2.5">
                  <span className="text-sm font-medium">Ativo</span>
                  <Switch
                    checked={editing.active ?? true}
                    onCheckedChange={(v) => setEditing({ ...editing, active: v })}
                  />
                </div>
              </div>
              <div>
                <Label>Notas (interno)</Label>
                <Textarea
                  value={editing.notes ?? ""}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  placeholder="Ex: referência do pagamento, contrato, etc."
                  rows={2}
                  className="mt-1"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setOpen(false); setEditing(null); }}>
              Cancelar
            </Button>
            <Button
              onClick={save}
              disabled={upsert.isPending || !editing?.company_id}
              className="bg-[var(--match-navy,#183870)]"
            >
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
