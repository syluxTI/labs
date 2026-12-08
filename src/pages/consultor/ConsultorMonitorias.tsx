import { useState, useRef, useEffect } from "react";
import { Navigate } from "react-router-dom";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import type { Consultant } from "@/hooks/useConsulting";
import { uploadMonitoriaFile, getMonitoriaFileUrl } from "@/lib/storage-monitorias";
import { toast } from "sonner";
import { MonitoriaShareDialog, type MonitoriaShareData } from "@/components/consultor/MonitoriaShareDialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Pencil,
  Calendar,
  Clock,
  Image,
  FileText,
  Upload,
  X,
  Trash2,
  Share2,
  CheckCircle2,
  Lock,
} from "lucide-react";

const BORDEAUX = "#93000E";
const MONITORIA_MEET_LINK = "https://meet.google.com/vfv-xyyu-jpk";

export default function ConsultorMonitorias() {
  const { role } = useAuthContext();
  const queryClient = useQueryClient();

  if (role !== "cs") {
    return <Navigate to="/vanguard" replace />;
  }
  // Fetch all consultants for the presenter dropdown
  const { data: staffMembers } = useQuery({
    queryKey: ["consultant-presenters"],
    queryFn: async () => {
      const { data: roles } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", "consultant");
      const userIds = (roles || []).map((r) => r.user_id);
      if (!userIds.length) return [] as Consultant[];
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, avatar_url, is_active")
        .in("id", userIds)
        .order("full_name");
      return (data || []) as Consultant[];
    },
  });
  const imagemInputRef = useRef<HTMLInputElement>(null);
  const materialInputRef = useRef<HTMLInputElement>(null);

  // List
  const { data: monitorias = [], isLoading } = useQuery({
    queryKey: ["admin-monitorias"],
    queryFn: async () => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("monitorias" as any)
        .select("*")
        .order("data", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });

  // Resolve presenter names for the list
  const presenterIds = [...new Set(monitorias.map((m) => m.apresentador_id).filter(Boolean))];
  const { data: presenterProfiles } = useQuery({
    queryKey: ["presenter-profiles", presenterIds.join(",")],
    queryFn: async () => {
      if (!presenterIds.length) return {};
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url")
        .in("id", presenterIds);
      const map: Record<string, { full_name: string; avatar_url: string | null }> = {};
      for (const p of data || []) map[p.id] = p;
      return map;
    },
    enabled: presenterIds.length > 0,
  });

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [shareMonitoria, setShareMonitoria] = useState<MonitoriaShareData | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tema, setTema] = useState("");
  const [descricao, setDescricao] = useState("");
  const [data, setData] = useState("");
  const [horario, setHorario] = useState("");
  const [apresentadorId, setApresentadorId] = useState("");
  const [imagemFile, setImagemFile] = useState<File | null>(null);
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [existingImagem, setExistingImagem] = useState("");
  const [existingMaterial, setExistingMaterial] = useState("");

  function resetForm() {
    setEditingId(null);
    setTema("");
    setDescricao("");
    setData("");
    setHorario("");
    setApresentadorId("");
    setImagemFile(null);
    setMaterialFile(null);
    setExistingImagem("");
    setExistingMaterial("");
  }

  function openCreate() {
    resetForm();
    setDialogOpen(true);
  }

  function openEdit(m: any) {
    setEditingId(m.id);
    setTema(m.tema || "");
    setDescricao(m.descricao || "");
    setData(m.data || "");
    setHorario((m.horario || "").slice(0, 5));
    setApresentadorId(m.apresentador_id || "");
    setImagemFile(null);
    setMaterialFile(null);
    setExistingImagem(m.imagem_url || "");
    setExistingMaterial(m.material_path || "");
    setDialogOpen(true);
  }

  // Save mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      let monitoriaId = editingId;
      const isNew = !editingId;

      // Insert or update the row first
      if (editingId) {
        const { error } = await supabase
          .schema('vanguard')
          .from("monitorias" as any)
          .update({
            tema,
            descricao,
            data,
            horario,
            apresentador_id: apresentadorId || null,
          } as any)
          .eq("id", editingId);
        if (error) throw error;
      } else {
        const { data: row, error } = await supabase
          .schema('vanguard')
          .from("monitorias" as any)
          .insert({
            tema,
            descricao,
            data,
            horario,
            link: MONITORIA_MEET_LINK,
            apresentador_id: apresentadorId || null,
          } as any)
          .select("id")
          .single();
        if (error) throw error;
        monitoriaId = row.id;
      }

      // Upload files if selected
      const updates: Record<string, string> = {};

      if (imagemFile && monitoriaId) {
        const path = await uploadMonitoriaFile(monitoriaId, imagemFile, "img");
        updates.imagem_url = path;
      }

      if (materialFile && monitoriaId) {
        const path = await uploadMonitoriaFile(monitoriaId, materialFile, "mat");
        updates.material_path = path;
      }

      if (Object.keys(updates).length > 0 && monitoriaId) {
        const { error } = await supabase
          .schema('vanguard')
          .from("monitorias" as any)
          .update(updates as any)
          .eq("id", monitoriaId);
        if (error) throw error;
      }

      // Re-fetch the row (with the fixed link) for new monitorias so the share dialog can display it
      let createdMonitoria: MonitoriaShareData | null = null;
      if (isNew && monitoriaId) {
        const { data: row } = await supabase
          .schema('vanguard')
          .from("monitorias" as any)
          .select("id, tema, descricao, data, horario, link, apresentador_id")
          .eq("id", monitoriaId)
          .single();
        createdMonitoria = (row as unknown as MonitoriaShareData) || null;
      }

      return { isNew, monitoria: createdMonitoria };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["admin-monitorias"] });
      queryClient.invalidateQueries({ queryKey: ["monitoria-semanal"] });
      toast.success(editingId ? "Monitoria atualizada!" : "Monitoria criada!");
      setDialogOpen(false);
      resetForm();
      if (result?.isNew && result.monitoria) {
        setShareMonitoria(result.monitoria);
      }
    },
    onError: (err: any) => {
      const msg = err?.message || "";
      if (msg.includes("7 dias")) {
        toast.error("As monitorias devem ter no mínimo 7 dias de intervalo entre si.");
      } else {
        toast.error("Erro ao salvar monitoria: " + msg);
      }
    },
  });


  // Delete mutation
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.schema('vanguard').from("monitorias" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-monitorias"] });
      queryClient.invalidateQueries({ queryKey: ["monitoria-semanal"] });
      toast.success("Monitoria removida!");
      setDeleteId(null);
    },
    onError: () => {
      toast.error("Erro ao remover monitoria");
    },
  });

  // Toggle material release: lets CS unlock/lock the download for clients
  const toggleReleaseMutation = useMutation({
    mutationFn: async ({ id, release }: { id: string; release: boolean }) => {
      const { error } = await supabase
        .schema('vanguard')
        .from("monitorias" as any)
        .update({ material_released: release } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-monitorias"] });
      queryClient.invalidateQueries({ queryKey: ["monitoria-semanal"] });
      toast.success(vars.release ? "Material liberado para download!" : "Material bloqueado.");
    },
    onError: () => {
      toast.error("Erro ao alterar status do material.");
    },
  });

  // Signed URLs for list display
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    monitorias.forEach(async (m) => {
      if (m.imagem_url && !m.imagem_url.startsWith("http") && !signedUrls[m.id]) {
        const url = await getMonitoriaFileUrl(m.imagem_url);
        if (url) setSignedUrls((prev) => ({ ...prev, [m.id]: url }));
      }
    });
  }, [monitorias]);

  function formatDate(d: string) {
    const [y, m, day] = d.split("-");
    return `${day}/${m}/${y}`;
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Monitorias Semanais</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gerencie as monitorias semanais para os clientes.
          </p>
        </div>
        <Button className="gap-2 text-white" style={{ backgroundColor: BORDEAUX }} onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Nova Monitoria
        </Button>
      </div>

      {/* List */}
      {monitorias.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Nenhuma monitoria cadastrada.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {monitorias.map((m) => {
            const presenter = presenterProfiles?.[m.apresentador_id];
            const imgSrc = m.imagem_url?.startsWith("http") ? m.imagem_url : signedUrls[m.id];
            const today = new Date().toISOString().split("T")[0];
            const monitoriaDate = new Date(m.data);
            const endDate = new Date(monitoriaDate.getTime() + 6 * 86400000).toISOString().split("T")[0];
            const isActive = today >= m.data && today <= endDate;
            const isPast = today > endDate;
            const statusLabel = isActive ? "Ativa" : isPast ? "Encerrada" : "Agendada";
            return (
              <Card key={m.id} className="hover:shadow-md transition-shadow">
                <CardContent className="py-4">
                  <div className="flex items-center gap-4">
                    {/* Thumbnail */}
                    <div className="w-20 h-20 rounded-lg overflow-hidden bg-muted shrink-0">
                      {imgSrc ? (
                        <img src={imgSrc} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Image className="h-6 w-6 text-muted-foreground" />
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-sm truncate">{m.tema}</h3>
                        <Badge
                          variant="outline"
                          className="shrink-0 text-xs"
                          style={isActive
                            ? { backgroundColor: BORDEAUX + "10", color: BORDEAUX, borderColor: BORDEAUX + "40" }
                            : {}
                          }
                        >
                          {statusLabel}
                        </Badge>
                        {m.material_path && (
                          <Badge variant="outline" className="shrink-0 text-xs gap-1">
                            <FileText className="h-3 w-3" />
                            Material
                          </Badge>
                        )}
                        {m.material_path && (
                          <Badge
                            variant="outline"
                            className="shrink-0 text-xs gap-1"
                            style={m.material_released
                              ? { backgroundColor: "#10b98115", color: "#047857", borderColor: "#10b98140" }
                              : { backgroundColor: "#6b728015", color: "#374151", borderColor: "#6b728040" }
                            }
                          >
                            {m.material_released ? <CheckCircle2 className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                            {m.material_released ? "Liberado" : "Bloqueado"}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {formatDate(m.data)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {m.horario?.slice(0, 5)}
                        </span>
                        {presenter && (
                          <span className="flex items-center gap-1">
                            <Avatar className="h-4 w-4">
                              <AvatarImage src={presenter.avatar_url || undefined} />
                              <AvatarFallback className="text-[8px]">
                                {(presenter.full_name || "?")[0]}
                              </AvatarFallback>
                            </Avatar>
                            {presenter.full_name}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      {m.material_path && (
                        m.material_released ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5"
                            disabled={toggleReleaseMutation.isPending}
                            onClick={() => toggleReleaseMutation.mutate({ id: m.id, release: false })}
                          >
                            <Lock className="h-3.5 w-3.5" />
                            Bloquear
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            className="gap-1.5 text-white bg-emerald-600 hover:bg-emerald-700"
                            disabled={toggleReleaseMutation.isPending}
                            onClick={() => toggleReleaseMutation.mutate({ id: m.id, release: true })}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Liberar Material
                          </Button>
                        )
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Compartilhar link e mensagem"
                        onClick={() => setShareMonitoria({
                          id: m.id,
                          tema: m.tema,
                          descricao: m.descricao,
                          data: m.data,
                          horario: m.horario,
                          link: m.link,
                          apresentador_id: m.apresentador_id,
                        })}
                      >
                        <Share2 className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(m)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteId(m.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg overflow-hidden">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Monitoria" : "Nova Monitoria"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Tema *</Label>
              <Input value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ex: CRM na Prática" />
            </div>

            <div>
              <Label>Descrição</Label>
              <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Descrição da monitoria..." rows={3} />
            </div>

            <div>
              <Label>Data *</Label>
              <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </div>

            <div>
              <Label>Horário *</Label>
              <Input type="time" value={horario} onChange={(e) => setHorario(e.target.value)} />
            </div>

            <div>
              <Label>Apresentador</Label>
              <Select value={apresentadorId} onValueChange={setApresentadorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o apresentador" />
                </SelectTrigger>
                <SelectContent>
                  {staffMembers?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={c.avatar_url || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {(c.full_name || "?")[0]}
                          </AvatarFallback>
                        </Avatar>
                        {c.full_name}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Image upload */}
            <div>
              <Label>Imagem de capa</Label>
              <input
                ref={imagemInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setImagemFile(e.target.files?.[0] || null)}
              />
              <div className="flex items-center gap-2 mt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => imagemInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {imagemFile ? "Trocar" : "Upload"}
                </Button>
                {imagemFile && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1 min-w-0">
                    <span className="truncate max-w-[200px]">{imagemFile.name}</span>
                    <button className="shrink-0" onClick={() => setImagemFile(null)}><X className="h-3 w-3" /></button>
                  </span>
                )}
                {!imagemFile && existingImagem && (
                  <span className="text-xs text-muted-foreground">Imagem atual mantida</span>
                )}
              </div>
            </div>

            {/* Material upload */}
            <div>
              <Label>Material para download</Label>
              <input
                ref={materialInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx"
                className="hidden"
                onChange={(e) => setMaterialFile(e.target.files?.[0] || null)}
              />
              <div className="flex items-center gap-2 mt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => materialInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {materialFile ? "Trocar" : "Upload"}
                </Button>
                {materialFile && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1 min-w-0">
                    <span className="truncate max-w-[200px]">{materialFile.name}</span>
                    <button className="shrink-0" onClick={() => setMaterialFile(null)}><X className="h-3 w-3" /></button>
                  </span>
                )}
                {!materialFile && existingMaterial && (
                  <span className="text-xs text-muted-foreground">Material atual mantido</span>
                )}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              className="text-white"
              style={{ backgroundColor: BORDEAUX }}
              disabled={!tema || !data || !horario || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? "Salvando..." : editingId ? "Salvar" : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Share dialog — shown after a new monitoria is created */}
      <MonitoriaShareDialog
        open={!!shareMonitoria}
        onOpenChange={(open) => !open && setShareMonitoria(null)}
        monitoria={shareMonitoria}
        apresentadorName={
          shareMonitoria?.apresentador_id
            ? staffMembers?.find((c) => c.id === shareMonitoria.apresentador_id)?.full_name || null
            : null
        }
      />

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover monitoria</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover esta monitoria? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
