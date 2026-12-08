import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Settings, Shield, Database, Users, ToggleRight, Loader2 } from "lucide-react";
import {
  useProductVisibility,
  useToggleProductVisibility,
  type ProductSlug,
} from "@/hooks/useProductVisibility";
import { GoogleCalendarCard } from "./GoogleCalendarCard";
import { ConviteWhatsAppCard } from "./ConviteWhatsAppCard";

const PRODUCT_META: Array<{ slug: ProductSlug; label: string; description: string }> = [
  { slug: "vanguard", label: "Vanguard",  description: "Consultoria 360°" },
  { slug: "maestro",  label: "MaestroIA", description: "Marketing e Vendas com IA" },
  // "Academia do Gestor" era a descrição do Core aqui — colidia com o nome do
  // produto novo. O tagline do Core em /produtos é "Jornada do Gestor".
  { slug: "core",     label: "Core",      description: "Jornada do Gestor" },
  { slug: "atlas",    label: "Atlas",     description: "Programa de aceleração" },
  { slug: "salus",    label: "Pulso",     description: "Programa de aceleração" },
  { slug: "match",    label: "BRL Match", description: "Networking entre empresas" },
  { slug: "academia", label: "Academia Empresarial do Gestor", description: "Trilha de formação para pequenos gestores" },
];

function ProductVisibilityCard() {
  const { data: visibility, isLoading } = useProductVisibility();
  const toggle = useToggleProductVisibility();

  return (
    <Card className="md:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ToggleRight className="w-5 h-5 text-primary" />
          Visibilidade de Produtos
        </CardTitle>
        <CardDescription>
          Controle global do que aparece em /produtos. Quando desabilitado, o produto
          fica invisível pra clientes e bloqueia URL direta. Staff sempre vê (pra
          não trancar admin fora).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {PRODUCT_META.map((p) => {
              const row = visibility?.[p.slug];
              const enabled = row?.is_enabled ?? true;
              const isPending =
                toggle.isPending && toggle.variables?.product === p.slug;
              return (
                <div
                  key={p.slug}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 hover:bg-muted/30 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{p.label}</span>
                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        {p.slug}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">
                      {p.description}
                    </p>
                    {row?.updated_at && (
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Última atualização: {new Date(row.updated_at).toLocaleString("pt-BR")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isPending && (
                      <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                    )}
                    <span
                      className={
                        enabled
                          ? "text-xs font-bold text-emerald-400"
                          : "text-xs font-bold text-muted-foreground"
                      }
                    >
                      {enabled ? "Habilitado" : "Desabilitado"}
                    </span>
                    <Switch
                      checked={enabled}
                      disabled={isPending}
                      onCheckedChange={(v) =>
                        toggle.mutate({ product: p.slug, enabled: v })
                      }
                      aria-label={`Habilitar/desabilitar ${p.label}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Configurações de sistema (admin/director) — migradas de
 * pages/admin/AdminConfiguracoes.tsx para a aba Configurações do Hub.
 * O header da aba fica no ConfiguracoesTab; aqui só os cards.
 */
export function SistemaSettings() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <ProductVisibilityCard />
      <GoogleCalendarCard className="md:col-span-2" />
      <ConviteWhatsAppCard className="md:col-span-2" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="w-5 h-5 text-primary" />
            Segurança
          </CardTitle>
          <CardDescription>
            Configurações de autenticação e permissões
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Gerencie políticas de senha, sessões e controle de acesso.
          </p>
          <Button variant="outline" size="sm" disabled>
            Em breve
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="w-5 h-5 text-primary" />
            Banco de Dados
          </CardTitle>
          <CardDescription>
            Acesso ao Supabase Dashboard
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Acesse o painel do Supabase para gerenciar dados diretamente.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open("https://supabase.com/dashboard/project/blrufsaciiefiujeeifn", "_blank")}
          >
            Abrir Supabase
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="w-5 h-5 text-primary" />
            Roles do Sistema
          </CardTitle>
          <CardDescription>
            Roles disponíveis no sistema
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">admin</span>
              <span>Acesso total</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">director</span>
              <span>Visão estratégica</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">manager</span>
              <span>Gestão de equipe</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">consultant</span>
              <span>Consultoria</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">cs</span>
              <span>Customer Success</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">commercial</span>
              <span>Comercial</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">marketing</span>
              <span>Marketing</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">financial</span>
              <span>Financeiro</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">client</span>
              <span>Cliente</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings className="w-5 h-5 text-primary" />
            Sistema
          </CardTitle>
          <CardDescription>
            Informações do sistema
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Versão</span>
              <span>1.0.0</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Ambiente</span>
              <span>Produção</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Supabase</span>
              <span className="font-mono text-xs">blrufsaci...</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
