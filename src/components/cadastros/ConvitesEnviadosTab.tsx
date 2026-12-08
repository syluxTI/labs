import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PRODUCTS, type ProductSlug } from "./products";
import { useClientInvites, type ClientInviteRow } from "@/hooks/useClientInvites";
import { useCompaniesList } from "@/hooks/useCompaniesList";
import { SkeletonRows, SkeletonText } from "@/components/shared/Skeletons";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

const ACCENT = Object.fromEntries(
  PRODUCTS.map((p) => [p.slug, p.accent]),
) as Record<ProductSlug, string>;
const LABEL = Object.fromEntries(
  PRODUCTS.map((p) => [p.slug, p.label]),
) as Record<ProductSlug, string>;

function fmt(ts: string): string {
  return format(new Date(ts), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
}

// Situação da liberação dos produtos do convite, embaixo dos badges.
function AcessoDoConvite({ inv }: { inv: ClientInviteRow }) {
  if (inv.produtos_liberados_em) {
    return (
      <span className="text-xs text-green-700">
        Liberados em {fmt(inv.produtos_liberados_em)}
      </span>
    );
  }
  if (inv.produtos_erro) {
    return (
      <span className="text-xs text-destructive" title={inv.produtos_erro}>
        Não liberado: {inv.produtos_erro}
      </span>
    );
  }
  if (!inv.libera_produtos) {
    return (
      <span className="text-xs text-muted-foreground">
        Convite antigo: liberação manual
      </span>
    );
  }
  return (
    <span className="text-xs text-muted-foreground">
      Liberados quando o cliente se cadastrar
    </span>
  );
}

function WhatsAppDoConvite({ inv }: { inv: ClientInviteRow }) {
  if (!inv.client_whatsapp) return null;
  const numero = formatBrPhoneDisplay(inv.client_whatsapp) || inv.client_whatsapp;
  const status = inv.whatsapp_status ?? "";
  if (status === "sent") {
    return <span className="text-xs text-green-700">WhatsApp {numero}: enviado</span>;
  }
  if (status.startsWith("failed")) {
    return (
      <span className="text-xs text-destructive" title={inv.whatsapp_error ?? status}>
        WhatsApp {numero}: não enviado
      </span>
    );
  }
  if (status.startsWith("skipped")) {
    return (
      <span className="text-xs text-muted-foreground">
        WhatsApp {numero}: integração desligada no envio
      </span>
    );
  }
  return <span className="text-xs text-muted-foreground">WhatsApp {numero}</span>;
}

// Empresa escolhida no envio. Convite anterior a essa regra não tem.
function EmpresaDoConvite({
  companyId,
  names,
  loading,
}: {
  companyId: string | null;
  names: Map<string, string>;
  loading: boolean;
}) {
  if (!companyId) {
    return <span className="text-xs text-muted-foreground">Sem empresa no convite</span>;
  }
  if (loading && !names.has(companyId)) {
    return <SkeletonText className="w-32" label="Carregando empresa" />;
  }
  return <span className="text-sm">{names.get(companyId) ?? "Empresa removida"}</span>;
}

// Aba read-only: histórico de convites enviados pelo CS, com a empresa de
// cada um, rastreio de abertura (colunas separadas pra envio e abertura do
// convite) e da liberação dos produtos marcados.
export function ConvitesEnviadosTab() {
  const { data: invites = [], isLoading } = useClientInvites();
  const { data: companies = [], isLoading: companiesLoading } = useCompaniesList();
  const companyNames = new Map(
    companies.map((c) => [c.id, c.trading_name || c.name] as const),
  );

  if (isLoading) {
    return (
      <SkeletonRows rows={4} rowClassName="h-16" />
    );
  }

  if (invites.length === 0) {
    return (
      <div className="text-muted-foreground py-8 text-center">
        Nenhum convite enviado ainda.
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>CS</TableHead>
          <TableHead>Cliente</TableHead>
          <TableHead>Empresa</TableHead>
          <TableHead>Produtos</TableHead>
          <TableHead>Enviado em</TableHead>
          <TableHead>Abriu o convite em</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invites.map((inv) => (
          <TableRow key={inv.id}>
            <TableCell className="font-medium">
              {inv.sender?.full_name || inv.sender?.email || "—"}
            </TableCell>
            <TableCell>
              <div className="flex flex-col">
                {inv.client_name && (
                  <span className="font-medium">{inv.client_name}</span>
                )}
                <span className="text-sm text-muted-foreground">
                  {inv.client_email}
                </span>
                <WhatsAppDoConvite inv={inv} />
              </div>
            </TableCell>
            <TableCell>
              <EmpresaDoConvite
                companyId={inv.company_id}
                names={companyNames}
                loading={companiesLoading}
              />
            </TableCell>
            <TableCell>
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap gap-1">
                  {inv.products.map((p) => (
                    <Badge
                      key={p}
                      variant="outline"
                      className="text-xs"
                      style={{ borderColor: ACCENT[p], color: ACCENT[p] }}
                    >
                      {LABEL[p] ?? p}
                    </Badge>
                  ))}
                </div>
                <AcessoDoConvite inv={inv} />
              </div>
            </TableCell>
            <TableCell className="whitespace-nowrap">{fmt(inv.sent_at)}</TableCell>
            <TableCell className="whitespace-nowrap">
              {inv.opened_at ? (
                <span className="text-green-700">{fmt(inv.opened_at)}</span>
              ) : (
                <Badge
                  variant="outline"
                  className="bg-yellow-100 text-yellow-900 border-yellow-300"
                >
                  Pendente — ainda não abriu o convite
                </Badge>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
