import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SkeletonFields } from "@/components/shared/Skeletons";
import { formatBrPhoneDisplay, formatBrPhoneInput } from "@/lib/br-phone";
import {
  useCheckConviteWhatsAppInstance,
  useConviteWhatsAppSettings,
  useSendConviteWhatsAppTest,
  useUpdateConviteWhatsApp,
  type ConviteWhatsAppConnection,
  type ConviteWhatsAppInstance,
} from "@/hooks/useConviteWhatsApp";

const NONE = "__none__";

export function ConviteWhatsAppCard({ className }: { className?: string }) {
  const settings = useConviteWhatsAppSettings();
  const update = useUpdateConviteWhatsApp();
  const test = useSendConviteWhatsAppTest();
  const [instance, setInstance] = useState<string>(NONE);
  const [template, setTemplate] = useState("");
  const [phone, setPhone] = useState("");
  const [adding, setAdding] = useState(false);

  const data = settings.data;

  useEffect(() => {
    setInstance(data?.instance_id ?? NONE);
    setTemplate(data?.template ?? "");
  }, [data?.instance_id, data?.template]);

  if (settings.isLoading) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="h-5 w-5 text-primary" />
            Convite por WhatsApp
          </CardTitle>
          <CardDescription>Integração uazapi dos convites de cadastro</CardDescription>
        </CardHeader>
        <CardContent>
          <SkeletonFields fields={3} label="Carregando a integração do WhatsApp" />
        </CardContent>
      </Card>
    );
  }

  if (settings.error || !data) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="h-5 w-5 text-primary" />
            Convite por WhatsApp
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Não foi possível carregar a integração. {(settings.error as Error)?.message}
        </CardContent>
      </Card>
    );
  }

  const dirty = (data.instance_id ?? NONE) !== instance || data.template !== template;

  async function salvar(patch: { enabled?: boolean; instance_id?: string | null; template?: string }) {
    try {
      await update.mutateAsync({ action: "save", ...patch });
      toast.success("Integração do convite por WhatsApp salva");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageCircle className="h-5 w-5 text-primary" />
          Convite por WhatsApp
        </CardTitle>
        <CardDescription>
          Quando ligada, o convite de cadastro sai por e-mail e também por WhatsApp, pela instância da uazapi
          escolhida aqui. O cliente recebe o mesmo link de cadastro.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Enviar convite por WhatsApp</p>
            <p className="text-xs text-muted-foreground">
              {data.enabled
                ? "Ligado: convites com WhatsApp informado saem pelos dois canais."
                : "Desligado: o convite sai só por e-mail, mesmo com WhatsApp informado."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {update.isPending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            <Switch
              checked={data.enabled}
              disabled={update.isPending}
              onCheckedChange={(v) => salvar({ enabled: v })}
              aria-label="Enviar convite por WhatsApp"
            />
          </div>
        </div>

        {data.enabled && !data.instance_id ? (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Escolha uma instância: sem ela nenhum convite sai por WhatsApp.</p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="convite-wa-instance">Instância da uazapi</Label>
            <Select value={instance} onValueChange={setInstance} disabled={update.isPending}>
              <SelectTrigger id="convite-wa-instance" aria-label="Instância do convite por WhatsApp">
                <SelectValue placeholder="Escolha a instância" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Nenhuma (sem WhatsApp)</SelectItem>
                {data.instances.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name} · {i.api_url.replace(/^https?:\/\//, "")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={() =>
              salvar({
                instance_id: instance === NONE ? null : instance,
                template: template.trim(),
              })
            }
            disabled={!dirty || update.isPending || !template.trim()}
          >
            {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Salvar
          </Button>
        </div>

        {data.instance_id && (data.instance_id ?? NONE) === instance ? (
          <ConnectionLine connection={data.connection} />
        ) : null}

        <div className="space-y-2 border-t pt-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold">Instâncias da uazapi</p>
              <p className="text-xs text-muted-foreground">
                Servidores cadastrados. A escolhida acima é a que envia os convites.
              </p>
            </div>
            {!adding ? (
              <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4" /> Cadastrar instância
              </Button>
            ) : null}
          </div>

          {adding ? <NewInstanceForm onDone={() => setAdding(false)} /> : null}

          {data.instances.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              Nenhuma instância cadastrada ainda.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border">
              {data.instances.map((i) => (
                <InstanceRow key={i.id} instance={i} />
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="convite-wa-template">Mensagem do convite</Label>
          <Textarea
            id="convite-wa-template"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            rows={7}
            maxLength={2000}
            className="font-mono text-xs"
          />
          <p className="text-xs text-muted-foreground">
            Placeholders: <code>{"{{nome}}"}</code>, <code>{"{{primeiro_nome}}"}</code>,{" "}
            <code>{"{{produtos}}"}</code>, <code>{"{{empresa}}"}</code> e <code>{"{{link}}"}</code> (obrigatório, é o
            link de cadastro).
          </p>
          {template.trim() !== data.default_template.trim() ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => setTemplate(data.default_template)}
            >
              Voltar ao texto padrão
            </Button>
          ) : null}
        </div>

        {data.instance_id ? (
          <form
            className="flex flex-col gap-2 border-t pt-4 sm:flex-row"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await test.mutateAsync(phone);
                toast.success("Convite de teste enviado por WhatsApp");
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          >
            <Input
              value={phone}
              onChange={(e) => setPhone(formatBrPhoneInput(e.target.value))}
              placeholder="WhatsApp com DDD, ex.: (61) 99999-0000"
              inputMode="tel"
              aria-label="WhatsApp para o teste"
              className="sm:max-w-xs"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={test.isPending || phone.replace(/\D/g, "").length < 10}
            >
              {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar teste
            </Button>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ConnectionLine({ connection }: { connection: ConviteWhatsAppConnection | null }) {
  if (!connection) return null;
  if (connection.error) {
    return (
      <p className="flex items-start gap-2 text-sm text-red-700">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {connection.error}
      </p>
    );
  }
  if (!connection.connected) {
    return (
      <p className="flex items-start gap-2 text-sm text-red-700">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> Instância desconectada ({connection.state}). Reconecte o número
        na uazapi; até lá os convites por WhatsApp falham.
      </p>
    );
  }
  return (
    <p className="flex items-center gap-2 text-sm text-emerald-700">
      <CheckCircle2 className="h-4 w-4" /> Conectado
      {connection.number ? ` · ${formatBrPhoneDisplay(`+${connection.number}`) || connection.number}` : ""}
      {connection.profileName ? ` · ${connection.profileName}` : ""}
    </p>
  );
}

const USO_LABEL: Record<string, string> = { convite: "Convite", match: "Match" };

function InstanceRow({ instance }: { instance: ConviteWhatsAppInstance }) {
  const update = useUpdateConviteWhatsApp();
  const check = useCheckConviteWhatsAppInstance();
  const [editing, setEditing] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [conexao, setConexao] = useState<ConviteWhatsAppConnection | null>(null);
  const usos = instance.used_by ?? [];

  async function testar() {
    try {
      const r = await check.mutateAsync(instance.id);
      setConexao(r.connection);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function apagar() {
    try {
      await update.mutateAsync({ action: "delete_instance", id: instance.id, confirm: true });
      setConfirmando(false);
      toast.success("Instância apagada");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium">{instance.name}</p>
          <Badge variant={instance.status === "connected" ? "secondary" : "outline"} className="text-[11px]">
            {instance.status === "connected" ? "conectada" : instance.status}
          </Badge>
          {usos.map((u) => (
            <Badge key={u} className="text-[11px]">
              {USO_LABEL[u] ?? u}
            </Badge>
          ))}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {instance.api_url.replace(/^https?:\/\//, "")}
          {instance.key_hint ? ` · token ${instance.key_hint}` : ""}
        </p>
        {conexao ? (
          <div className="text-xs">
            <ConnectionLine connection={conexao} />
          </div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          onClick={testar}
          disabled={check.isPending}
          aria-label={`Testar conexão de ${instance.name}`}
        >
          {check.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          <span className="hidden sm:inline">Testar</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setEditing(true)}
          aria-label={`Editar ${instance.name}`}
        >
          <Pencil className="h-4 w-4" />
          <span className="hidden sm:inline">Editar</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          onClick={() => setConfirmando(true)}
          aria-label={`Apagar ${instance.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <EditInstanceDialog
        instance={instance}
        open={editing}
        onOpenChange={setEditing}
      />

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar “{instance.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {usos.length > 0
                ? `Esta instância está em uso (${usos
                    .map((u) => USO_LABEL[u] ?? u)
                    .join(", ")}). Apagar desliga o envio por WhatsApp nesses lugares até escolher outra.`
                : "O cadastro da instância sai da lista. A conta na uazapi não é afetada."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={update.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                apagar();
              }}
              disabled={update.isPending}
            >
              {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function EditInstanceDialog({
  instance,
  open,
  onOpenChange,
}: {
  instance: ConviteWhatsAppInstance;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const update = useUpdateConviteWhatsApp();
  const [name, setName] = useState(instance.name);
  const [url, setUrl] = useState(instance.api_url);
  const [token, setToken] = useState("");

  useEffect(() => {
    if (open) {
      setName(instance.name);
      setUrl(instance.api_url);
      setToken("");
    }
  }, [open, instance.name, instance.api_url]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await update.mutateAsync({
        action: "update_instance",
        id: instance.id,
        name: name.trim(),
        api_url: url.trim(),
        ...(token.trim() ? { api_key: token.trim() } : {}),
      });
      toast.success("Instância atualizada");
      onOpenChange(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar instância</DialogTitle>
          <DialogDescription>
            Trocar a URL ou o token refaz o teste de conexão antes de salvar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor={`edit-wa-name-${instance.id}`}>Nome</Label>
            <Input
              id={`edit-wa-name-${instance.id}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`edit-wa-url-${instance.id}`}>URL do servidor uazapi</Label>
            <Input
              id={`edit-wa-url-${instance.id}`}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              inputMode="url"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`edit-wa-token-${instance.id}`}>Token da instância</Label>
            <Input
              id={`edit-wa-token-${instance.id}`}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              type="password"
              autoComplete="off"
              placeholder={`${instance.key_hint ?? "••••"} — deixe vazio para manter`}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={update.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={update.isPending || !name.trim() || !url.trim()}>
              {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Salvar instância
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewInstanceForm({ onDone }: { onDone: () => void }) {
  const update = useUpdateConviteWhatsApp();
  const [name, setName] = useState("BRL Convites");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await update.mutateAsync({
        action: "create_instance",
        name: name.trim(),
        api_url: url.trim(),
        api_key: token.trim(),
      });
      toast.success("Instância cadastrada e escolhida para os convites");
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border p-4">
      <p className="text-sm font-medium">Cadastrar instância da uazapi</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="convite-wa-name">Nome</Label>
          <Input
            id="convite-wa-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="convite-wa-url">URL do servidor uazapi</Label>
          <Input
            id="convite-wa-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://suaempresa.uazapi.com"
            inputMode="url"
            required
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="convite-wa-token">Token da instância</Label>
        <Input
          id="convite-wa-token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          type="password"
          autoComplete="off"
          required
        />
        <p className="text-xs text-muted-foreground">
          O token da instância (não o admintoken do servidor). Testamos a conexão antes de salvar.
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={update.isPending || !url.trim() || !token.trim()}>
          {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Testar e salvar
        </Button>
        <Button type="button" variant="ghost" onClick={onDone} disabled={update.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
