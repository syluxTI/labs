import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Loader2, Plus, Send, Webhook, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SkeletonFields, SkeletonRows } from "@/components/shared/Skeletons";
import {
  useMatchWhatsAppSettings,
  useSendMatchWhatsAppTest,
  useUpdateMatchWhatsApp,
  type MatchWhatsAppConnection,
} from "@/hooks/match/useMatchWhatsApp";
import { TEMPLATE_KEY_LABELS, type NotificationTemplateKey } from "@/hooks/match/useNotificationTemplates";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

// Match › Configurações › WhatsApp — a instância da uazapi por onde saem todos
// os avisos do Match (match recebido, match mútuo, indicação cadastrada e nova
// empresa do interesse, com os botões Match / Recomendar / Ignorar).

const NONE = "__none__";

export function WhatsAppTab({ canEdit }: { canEdit: boolean }) {
  const settings = useMatchWhatsAppSettings();
  const update = useUpdateMatchWhatsApp();
  const [choice, setChoice] = useState<string>(NONE);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setChoice(settings.data?.instance_id ?? NONE);
  }, [settings.data?.instance_id]);

  if (settings.isLoading) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="pt-6">
            <SkeletonFields fields={2} label="Carregando a configuração do WhatsApp" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <SkeletonRows rows={4} rowClassName="h-9" label="Carregando a configuração do WhatsApp" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (settings.error || !settings.data) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Não foi possível carregar a configuração do WhatsApp. {(settings.error as Error)?.message}
        </CardContent>
      </Card>
    );
  }

  const data = settings.data;
  const dirty = (data.instance_id ?? NONE) !== choice;

  async function save() {
    try {
      await update.mutateAsync({ action: "select", instance_id: choice === NONE ? null : choice });
      toast.success(choice === NONE ? "WhatsApp do Match desligado" : "Instância do Match salva");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      {!data.instance_id ? (
        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>O WhatsApp do Match está desligado.</strong> Nenhum aviso sai por WhatsApp até você escolher uma
            instância. Push e e-mail continuam.
          </p>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Número do WhatsApp do Match</CardTitle>
          <CardDescription>
            Todos os avisos do Match por WhatsApp saem por esta instância da uazapi: match recebido, match mútuo,
            indicação cadastrada e nova empresa do interesse (com os botões Match, Recomendar e Ignorar).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="match-wa-instance">Instância</Label>
              <Select value={choice} onValueChange={setChoice} disabled={!canEdit || update.isPending}>
                <SelectTrigger id="match-wa-instance" aria-label="Instância do WhatsApp do Match">
                  <SelectValue placeholder="Escolha a instância" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Nenhuma (WhatsApp desligado)</SelectItem>
                  {data.instances.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.name} · {i.api_url.replace(/^https?:\/\//, "")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {canEdit ? (
              <Button onClick={save} disabled={!dirty || update.isPending}>
                {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Salvar
              </Button>
            ) : null}
          </div>

          {data.instance_id && !dirty ? <ConnectionLine connection={data.connection} /> : null}

          {canEdit ? (
            adding ? (
              <NewInstanceForm onDone={() => setAdding(false)} />
            ) : (
              <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
                <Plus className="h-4 w-4" /> Cadastrar outra instância
              </Button>
            )
          ) : (
            <p className="text-xs text-muted-foreground">Só admins do Match alteram a instância.</p>
          )}
        </CardContent>
      </Card>

      {data.instance_id ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Webhook className="h-4 w-4" /> Respostas dos botões
              </CardTitle>
              <CardDescription>
                Os cliques em Match, Recomendar e Ignorar voltam para o Match pelo webhook da instância. Os outros
                webhooks da instância (ex.: Disparos, n8n) continuam como estão.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.webhook?.ok ? (
                <p className="flex items-center gap-2 text-sm text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Webhook ativo: os botões funcionam.
                </p>
              ) : (
                <div className="space-y-1 text-sm text-amber-800">
                  {(data.webhook?.problems ?? ["Situação do webhook desconhecida."]).map((p) => (
                    <p key={p} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {p}
                    </p>
                  ))}
                </div>
              )}
              {canEdit && !data.webhook?.ok ? (
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      const r = await update.mutateAsync({ action: "register_webhook" });
                      if (r.webhook?.ok) toast.success("Webhook ativado");
                      else toast.error(r.webhook?.problems[0] ?? "A uazapi não confirmou o webhook");
                    } catch (e) {
                      toast.error((e as Error).message);
                    }
                  }}
                  disabled={update.isPending}
                >
                  {update.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {data.webhook?.registered ? "Corrigir webhook" : "Ativar webhook"}
                </Button>
              ) : null}
              {data.webhook?.url ? <p className="break-all text-xs text-muted-foreground">URL: {data.webhook.url}</p> : null}
            </CardContent>
          </Card>

          <TestCard canEdit={canEdit} />
        </>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mensagens que saem por WhatsApp</CardTitle>
          <CardDescription>
            Ligue, desligue ou mude o texto de cada uma em{" "}
            <Link to="/match/admin/notificacoes" className="font-medium text-primary underline-offset-2 hover:underline">
              Notificações
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y text-sm">
            {data.templates.map((t) => (
              <li key={t.key} className="flex items-center justify-between py-2">
                <span>{TEMPLATE_KEY_LABELS[t.key as NotificationTemplateKey] ?? t.key}</span>
                <Badge variant={t.enabled ? "default" : "secondary"}>{t.enabled ? "Ligada" : "Desligada"}</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function ConnectionLine({ connection }: { connection: MatchWhatsAppConnection | null }) {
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
        <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> Instância desconectada ({connection.state}). Reconecte o número na
        uazapi; até lá os avisos por WhatsApp falham.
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

function NewInstanceForm({ onDone }: { onDone: () => void }) {
  const update = useUpdateMatchWhatsApp();
  const [name, setName] = useState("BRL Match");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await update.mutateAsync({ action: "create_instance", name: name.trim(), api_url: url.trim(), api_key: token.trim() });
      toast.success("Instância cadastrada e escolhida para o Match");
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
          <Label htmlFor="wa-name">Nome</Label>
          <Input id="wa-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wa-url">URL do servidor uazapi</Label>
          <Input
            id="wa-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://suaempresa.uazapi.com"
            inputMode="url"
            required
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="wa-token">Token da instância</Label>
        <Input
          id="wa-token"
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

function TestCard({ canEdit }: { canEdit: boolean }) {
  const test = useSendMatchWhatsAppTest();
  const [phone, setPhone] = useState("");
  if (!canEdit) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Mensagem de teste</CardTitle>
        <CardDescription>Manda uma mensagem curta pela instância do Match para conferir o envio.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await test.mutateAsync(phone);
              toast.success("Mensagem de teste enviada");
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        >
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="WhatsApp com DDD, ex.: (61) 99999-0000"
            inputMode="tel"
            aria-label="WhatsApp para o teste"
            className="sm:max-w-xs"
          />
          <Button type="submit" variant="outline" disabled={test.isPending || phone.replace(/\D/g, "").length < 10}>
            {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Enviar teste
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
