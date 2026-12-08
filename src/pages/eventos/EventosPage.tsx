/**
 * Aba Eventos — onde os checkouts nascem.
 *
 * Cada linha é uma oferta vendável, e o que a equipe leva embora é o LINK: o
 * botão "Comprar" da LP externa aponta pra /checkout/<slug>. Quem paga tem a
 * conta criada e o produto liberado sozinho, sem ninguém confirmar nada na mão.
 *
 * VISUAL: usa deliberadamente a MESMA linguagem do checkout público
 * (.brl-checkout no index.css) — cartões brancos sobre cinza, bordas finas,
 * amarelo abacaxi como primária com tinta escura. Quem edita o evento vê os
 * mesmos blocos que o comprador vai ver, na mesma ordem. Página sempre clara,
 * como a de venda: os diálogos portam pro <body>, então cada DialogContent
 * carrega a classe de escopo (`brl-checkout chk-dialog`).
 *
 * Staff-only. A trava real está no banco (policies com is_internal_staff); esta
 * checagem de papel só evita renderizar uma tela vazia pra quem não deveria
 * estar aqui.
 */
import { Fragment, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MailWarning,
  Pencil,
  Plus,
  Receipt,
  Search,
  Tag,
  Ticket,
  Trash2,
  Users,
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { buyersToCsv, downloadCsv } from "@/lib/export-csv";
import { slugify } from "@/lib/trilha-materiais-mapping";
import {
  checkoutUrlFor,
  formatBrl,
  maskBrl,
  parseBrlToCents,
  PAYMENT_METHOD_LABELS,
  SELLABLE_PRODUCTS,
  emailNaoEntregue,
  filterBuyers,
  useCheckoutBuyers,
  useCheckoutOffersAdmin,
  useDeleteCoupon,
  useOfferCoupons,
  useOfferOrders,
  productLabel,
  useProductBundles,
  useProductPlans,
  useSaveCoupon,
  useSaveOffer,
  useToggleOfferActive,
  type CheckoutBuyer,
  type CheckoutOfferAdmin,
  type PaymentMethod,
} from "@/hooks/useCheckoutOffers";

/** Amarelo abacaxi — a primária da marca, a mesma do checkout público. */
const BRAND_YELLOW = "#FFCD01";
/** Tinta sobre o amarelo (branco sobre #FFCD01 dá ~1.7:1 e reprova em tudo). */
const INK_ON_YELLOW = "#1A1A1A";

const MUTED = { color: "var(--chk-muted)" } as const;

/** Switch com o track amarelo da marca (o token `primary` do app não vale aqui). */
const SWITCH_BRAND =
  "data-[state=checked]:bg-[#FFCD01] data-[state=unchecked]:bg-[#DFE3E8]";

const ALL_METHODS: PaymentMethod[] = ["credit_card", "pix", "boleto"];

/** ISO → valor de <input type="datetime-local"> no fuso do navegador. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

interface FormState {
  id?: string;
  name: string;
  slug: string;
  description: string;
  headline: string;
  bannerUrl: string;
  ctaLabel: string;
  sellerName: string;
  supportEmail: string;
  // O que a compra libera: um PROGRAMA (Vanguard, IRON) ou um produto avulso.
  // Espelha o XOR da tabela — o banco recusa os dois juntos.
  grantMode: "bundle" | "product";
  bundle_id: string;
  product: string;
  plan_id: string;
  amountInput: string;
  eventStart: string;
  eventEnd: string;
  eventLocation: string;
  paymentMethods: PaymentMethod[];
  maxInstallments: string;
  interestFree: string;
  monthlyInterest: string;
  maxQuantity: string;
  quantityLabel: string;
  is_active: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  description: "",
  headline: "Por apenas",
  bannerUrl: "",
  ctaLabel: "Pagar e Receber Agora",
  sellerName: "BRL Grupo",
  supportEmail: "operacoes@brleducacao.com.br",
  grantMode: "product",
  bundle_id: "",
  product: "match",
  plan_id: "",
  amountInput: "",
  eventStart: "",
  eventEnd: "",
  eventLocation: "",
  paymentMethods: ["pix"],
  maxInstallments: "1",
  interestFree: "1",
  monthlyInterest: "2.92",
  maxQuantity: "1",
  quantityLabel: "Quantidade",
  is_active: true,
};

export default function EventosPage() {
  const { isStaff, isLoading } = useAuthContext();
  const { toast } = useToast();

  const offersQuery = useCheckoutOffersAdmin();
  const plansQuery = useProductPlans();
  const bundlesQuery = useProductBundles();
  const saveOffer = useSaveOffer();
  const toggleActive = useToggleOfferActive();

  const [form, setForm] = useState<FormState | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [view, setView] = useState<"ofertas" | "clientes">("ofertas");
  const [ordersFor, setOrdersFor] = useState<CheckoutOfferAdmin | null>(null);
  const [couponsFor, setCouponsFor] = useState<CheckoutOfferAdmin | null>(null);

  // Planos do produto escolhido — plan_id é FK, então a lista tem que ser
  // filtrada, senão dá erro de constraint só na hora de salvar.
  const plansForProduct = useMemo(
    () => (plansQuery.data ?? []).filter((p) => p.product === form?.product),
    [plansQuery.data, form?.product],
  );

  const bundles = useMemo(() => bundlesQuery.data ?? [], [bundlesQuery.data]);
  // Só programas ativos no seletor. Inativo continua valendo nas ofertas que já
  // apontam para ele — a concessão não filtra por is_active de propósito, senão
  // desativar um programa apagaria o acesso de quem já comprou.
  const bundlesForPicker = useMemo(
    () => bundles.filter((b) => b.is_active || b.id === form?.bundle_id),
    [bundles, form?.bundle_id],
  );
  const selectedBundle = bundles.find((b) => b.id === form?.bundle_id) ?? null;

  if (isLoading) {
    return (
      <div className="brl-checkout flex flex-1 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" style={MUTED} />
      </div>
    );
  }
  if (!isStaff) return <Navigate to="/" replace />;

  const openNew = () => setForm({ ...EMPTY_FORM });

  const openEdit = (o: CheckoutOfferAdmin) =>
    setForm({
      id: o.id,
      name: o.name,
      slug: o.slug,
      description: o.description ?? "",
      headline: o.headline ?? "",
      bannerUrl: o.banner_url ?? "",
      ctaLabel: o.cta_label ?? "Pagar e Receber Agora",
      sellerName: o.seller_name ?? "",
      supportEmail: o.support_email ?? "",
      grantMode: o.bundle_id ? "bundle" : "product",
      bundle_id: o.bundle_id ?? "",
      product: o.product ?? "match",
      plan_id: o.plan_id ?? "",
      amountInput: (o.amount_cents / 100).toLocaleString("pt-BR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      eventStart: toLocalInput(o.event_starts_at),
      eventEnd: toLocalInput(o.event_ends_at),
      eventLocation: o.event_location ?? "",
      paymentMethods: o.payment_methods ?? ["pix"],
      maxInstallments: String(o.max_installments ?? 1),
      interestFree: String(o.interest_free_installments ?? 1),
      monthlyInterest: (Number(o.monthly_interest ?? 0) * 100).toFixed(2),
      maxQuantity: String(o.max_quantity ?? 1),
      quantityLabel: o.quantity_label ?? "Quantidade",
      is_active: o.is_active,
    });

  const copyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(checkoutUrlFor(slug));
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 2500);
    } catch {
      toast({ title: "Não foi possível copiar", variant: "destructive" });
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;

    const amount_cents = parseBrlToCents(form.amountInput);
    if (amount_cents <= 0) {
      toast({ title: "Informe um valor maior que zero.", variant: "destructive" });
      return;
    }
    if (form.grantMode === "bundle" && !form.bundle_id) {
      toast({ title: "Escolha o programa que a compra libera.", variant: "destructive" });
      return;
    }
    if (form.grantMode === "product" && !form.plan_id) {
      toast({ title: "Escolha o plano que a compra libera.", variant: "destructive" });
      return;
    }
    if (form.paymentMethods.length === 0) {
      toast({ title: "Habilite ao menos um meio de pagamento.", variant: "destructive" });
      return;
    }

    const slug = slugify(form.slug || form.name);
    if (!slug) {
      toast({ title: "Informe um nome válido.", variant: "destructive" });
      return;
    }

    const maxInstallments = Math.max(1, Math.min(12, Number(form.maxInstallments) || 1));
    const interestFree = Math.max(1, Math.min(maxInstallments, Number(form.interestFree) || 1));

    saveOffer.mutate(
      {
        id: form.id,
        slug,
        name: form.name.trim(),
        description: form.description.trim() || null,
        headline: form.headline.trim() || null,
        banner_url: form.bannerUrl.trim() || null,
        cta_label: form.ctaLabel.trim() || "Pagar e Receber Agora",
        seller_name: form.sellerName.trim() || null,
        support_email: form.supportEmail.trim() || null,
        // XOR: o lado não escolhido vai NULL. Mandar os dois derruba na CHECK
        // do banco, e é o banco que tem que ser a última palavra sobre isso.
        bundle_id: form.grantMode === "bundle" ? form.bundle_id : null,
        product: form.grantMode === "product" ? form.product : null,
        plan_id: form.grantMode === "product" ? form.plan_id : null,
        amount_cents,
        // Sempre sem prazo enquanto a expiração não estiver implementada.
        access_days: null,
        event_starts_at: fromLocalInput(form.eventStart),
        event_ends_at: fromLocalInput(form.eventEnd),
        event_location: form.eventLocation.trim() || null,
        payment_methods: form.paymentMethods,
        max_installments: maxInstallments,
        interest_free_installments: interestFree,
        monthly_interest: (Number(form.monthlyInterest) || 0) / 100,
        max_quantity: Math.max(1, Math.min(50, Number(form.maxQuantity) || 1)),
        quantity_label: form.quantityLabel.trim() || "Quantidade",
        is_active: form.is_active,
      },
      {
        onSuccess: () => {
          toast({ title: form.id ? "Evento atualizado." : "Evento criado." });
          setForm(null);
        },
        onError: (err) => {
          const msg = (err as { message?: string }).message ?? "Erro ao salvar.";
          toast({
            title: msg.includes("duplicate") ? "Já existe um evento com esse link." : msg,
            variant: "destructive",
          });
        },
      },
    );
  };

  const offers = offersQuery.data ?? [];
  const toggleMethod = (m: PaymentMethod) =>
    setForm((f) =>
      f
        ? {
            ...f,
            paymentMethods: f.paymentMethods.includes(m)
              ? f.paymentMethods.filter((x) => x !== m)
              : [...f.paymentMethods, m],
          }
        : f,
    );

  return (
    <div className="brl-checkout flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {/* Cabeçalho — mesmo cartão com faixa amarela do checkout */}
        <header className="chk-card chk-card--primary mb-5 flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <Ticket className="h-5 w-5 shrink-0" style={{ color: BRAND_YELLOW }} />
              Eventos
            </h1>
            <p className="mt-1 max-w-xl text-sm" style={MUTED}>
              Cada evento gera um link de checkout para colar no botão “Comprar” das landing
              pages. Quem paga tem a conta criada e o acesso liberado automaticamente.
            </p>
          </div>
          <button type="button" className="chk-cta chk-cta--auto" onClick={openNew}>
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Novo evento
            </span>
          </button>
        </header>

        {/* Duas perguntas diferentes: "o que estamos vendendo" e "quem comprou".
            A segunda atravessa as ofertas — é por isso que não cabe no diálogo
            de vendas de um evento só. */}
        <nav className="mb-5 flex gap-1.5">
          {([
            { id: "ofertas", label: "Eventos", icon: Ticket },
            { id: "clientes", label: "Clientes", icon: Users },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              className={view === t.id ? "chk-cta chk-cta--auto" : "chk-btn"}
              onClick={() => setView(t.id)}
            >
              <span className="flex items-center gap-2">
                <t.icon className="h-4 w-4" />
                {t.label}
              </span>
            </button>
          ))}
        </nav>

        {view === "clientes" && <BuyersView />}

        {view === "ofertas" && (
          <>
        {offersQuery.isLoading && (
          <div className="chk-card flex justify-center p-14">
            <Loader2 className="h-6 w-6 animate-spin" style={MUTED} />
          </div>
        )}

        {offersQuery.isError && (
          <div className="chk-card flex items-start gap-2 p-4 text-sm"
               style={{ color: "var(--chk-danger)" }}>
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Não foi possível carregar os eventos.</span>
          </div>
        )}

        {!offersQuery.isLoading && !offersQuery.isError && offers.length === 0 && (
          <div className="chk-card p-14 text-center" style={{ borderStyle: "dashed" }}>
            <Ticket className="mx-auto mb-3 h-10 w-10" style={{ color: "var(--chk-border)" }} />
            <p className="font-bold">Nenhum evento ainda</p>
            <p className="mt-1 text-sm" style={MUTED}>
              Crie o primeiro para gerar um link de checkout.
            </p>
          </div>
        )}

        <div className="space-y-3">
          {offers.map((offer) => (
            <div key={offer.id} className="chk-card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold">{offer.name}</h2>
                    {offer.bundle_id ? (
                      <span className="chk-chip">
                        {bundles.find((b) => b.id === offer.bundle_id)?.name ?? offer.bundle_id}
                        {" · "}
                        {(bundles.find((b) => b.id === offer.bundle_id)?.items ?? [])
                          .map((it) => productLabel(it.product))
                          .join(" + ") || "sem produtos"}
                      </span>
                    ) : (
                      <span className="chk-chip">{productLabel(offer.product)}</span>
                    )}
                    {!offer.is_active && (
                      <span className="chk-chip"
                            style={{ background: "rgba(192,57,43,.08)", color: "var(--chk-danger)" }}>
                        inativo
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm" style={MUTED}>
                    <strong style={{ color: "var(--chk-text)" }}>
                      {formatBrl(offer.amount_cents)}
                    </strong>
                    {offer.max_installments > 1 && <> · até {offer.max_installments}x</>}
                    {" · "}
                    {(offer.payment_methods ?? []).map((m) => PAYMENT_METHOD_LABELS[m]).join(", ")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Switch
                    className={SWITCH_BRAND}
                    checked={offer.is_active}
                    onCheckedChange={(v) => toggleActive.mutate({ id: offer.id, is_active: v })}
                    aria-label={offer.is_active ? "Desativar evento" : "Ativar evento"}
                  />
                  <button type="button" className="chk-btn" onClick={() => setCouponsFor(offer)}>
                    <Tag className="h-3.5 w-3.5" />
                    Cupons
                  </button>
                  <button type="button" className="chk-btn" onClick={() => setOrdersFor(offer)}>
                    <Receipt className="h-3.5 w-3.5" />
                    Vendas
                  </button>
                  <button type="button" className="chk-btn" onClick={() => openEdit(offer)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </button>
                </div>
              </div>

              <div className="chk-fill mt-3 flex items-center gap-2 px-3 py-2">
                <code className="min-w-0 flex-1 truncate text-xs" style={MUTED}>
                  {checkoutUrlFor(offer.slug)}
                </code>
                <button type="button" className="chk-btn chk-btn--sm shrink-0"
                        onClick={() => copyLink(offer.slug)}>
                  {copiedSlug === offer.slug ? (
                    <><Check className="h-3.5 w-3.5" />Copiado</>
                  ) : (
                    <><Copy className="h-3.5 w-3.5" />Copiar link</>
                  )}
                </button>
                <a className="chk-btn chk-btn--sm shrink-0" href={checkoutUrlFor(offer.slug)}
                   target="_blank" rel="noreferrer" aria-label="Abrir checkout">
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
          </>
        )}
      </div>

      {/* ── Criar / editar ─────────────────────────────────────────────── */}
      <Dialog open={form !== null} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="brl-checkout chk-dialog max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {form?.id ? "Editar evento" : "Novo evento"}
            </DialogTitle>
            <DialogDescription className="text-[13px]" style={MUTED}>
              Tudo aqui aparece na página de checkout, na mesma ordem. O valor e o que a
              compra libera são decididos no servidor — o navegador do comprador não
              influencia o preço.
            </DialogDescription>
          </DialogHeader>

          {form && (
            <form onSubmit={submit} className="space-y-4">
              <Section step={1} title="Oferta">
                <Field id="ev-name" label="Nome do evento">
                  <input
                    id="ev-name"
                    className="chk-input"
                    value={form.name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setForm((f) => (f ? { ...f, name, slug: f.id ? f.slug : slugify(name) } : f));
                    }}
                    placeholder="BRL Salus | Agosto"
                    required
                  />
                </Field>

                <Field id="ev-slug" label="Link do checkout">
                  <div className="flex items-center gap-1.5">
                    <span className="shrink-0 text-xs" style={MUTED}>/checkout/</span>
                    <input
                      id="ev-slug"
                      className="chk-input"
                      value={form.slug}
                      onChange={(e) => setForm((f) => (f ? { ...f, slug: e.target.value } : f))}
                      placeholder="salus-agosto"
                      required
                    />
                  </div>
                  {form.id && (
                    <p className="mt-1.5 text-xs" style={{ color: "#B45309" }}>
                      Mudar o link quebra as LPs que já apontam para o endereço antigo.
                    </p>
                  )}
                </Field>

                <Field id="ev-desc" label="Descrição">
                  <textarea
                    id="ev-desc"
                    className="chk-input"
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm((f) => (f ? { ...f, description: e.target.value } : f))}
                    placeholder="O que o comprador leva."
                  />
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="ev-headline" label="Chamada do preço">
                    <input id="ev-headline" className="chk-input" value={form.headline}
                           onChange={(e) => setForm((f) => (f ? { ...f, headline: e.target.value } : f))}
                           placeholder="Por apenas" />
                  </Field>
                  <Field id="ev-cta" label="Texto do botão">
                    <input id="ev-cta" className="chk-input" value={form.ctaLabel}
                           onChange={(e) => setForm((f) => (f ? { ...f, ctaLabel: e.target.value } : f))}
                           placeholder="Pagar e Receber Agora" />
                  </Field>
                </div>

                <Field id="ev-banner" label="Imagem do topo (URL)">
                  <input id="ev-banner" className="chk-input" value={form.bannerUrl}
                         onChange={(e) => setForm((f) => (f ? { ...f, bannerUrl: e.target.value } : f))}
                         placeholder="https://…" />
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="ev-seller" label="Oferecido por">
                    <input id="ev-seller" className="chk-input" value={form.sellerName}
                           onChange={(e) => setForm((f) => (f ? { ...f, sellerName: e.target.value } : f))}
                           placeholder="BRL Grupo" />
                  </Field>
                  <Field id="ev-support" label="E-mail de suporte">
                    <input id="ev-support" className="chk-input" value={form.supportEmail}
                           onChange={(e) => setForm((f) => (f ? { ...f, supportEmail: e.target.value } : f))}
                           placeholder="operacoes@brleducacao.com.br" />
                  </Field>
                </div>
              </Section>

              <Section step={2} title="Preço e acesso">
                {/* "Dias de acesso" saiu daqui: a expiração ainda não foi
                    implementada, e um campo editável seria a única forma de
                    reintroduzir prazo por acidente. O que a compra libera vale
                    sem prazo. Quando a regra existir, o campo volta. */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="ev-amount" label="Valor unitário">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 text-sm" style={MUTED}>R$</span>
                      <input id="ev-amount" className="chk-input" value={form.amountInput}
                             inputMode="numeric" required placeholder="0,00"
                             onChange={(e) =>
                               setForm((f) => (f ? { ...f, amountInput: maskBrl(e.target.value) } : f))
                             } />
                    </div>
                  </Field>
                </div>

                <Field id="ev-grant-mode" label="O que a compra libera">
                  <select
                    id="ev-grant-mode"
                    className="chk-input"
                    value={form.grantMode}
                    onChange={(e) =>
                      setForm((f) =>
                        f ? { ...f, grantMode: e.target.value as FormState["grantMode"] } : f,
                      )
                    }
                  >
                    <option value="product">Um produto</option>
                    <option value="bundle">Um programa (vários produtos)</option>
                  </select>
                </Field>

                {form.grantMode === "bundle" ? (
                  <Field id="ev-bundle" label="Programa">
                    <select
                      id="ev-bundle"
                      className="chk-input"
                      value={form.bundle_id}
                      onChange={(e) =>
                        setForm((f) => (f ? { ...f, bundle_id: e.target.value } : f))
                      }
                    >
                      <option value="" disabled>Escolha…</option>
                      {bundlesForPicker.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>

                    {/* O que o programa libera fica à vista: quem publica a
                        oferta precisa ver o acesso que está vendendo. */}
                    {selectedBundle && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="text-xs" style={MUTED}>Libera:</span>
                        {selectedBundle.items.map((it) => (
                          <span key={it.product} className="chk-chip">
                            {productLabel(it.product)}
                          </span>
                        ))}
                        {selectedBundle.items.length === 0 && (
                          <span className="text-xs" style={{ color: "var(--chk-danger)" }}>
                            nenhum produto cadastrado neste programa
                          </span>
                        )}
                      </div>
                    )}
                    <p className="mt-1.5 text-xs" style={MUTED}>
                      Os produtos de cada programa são definidos por migration — mudá-los
                      muda o acesso de todo mundo que comprar dali em diante.
                    </p>
                  </Field>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="ev-product" label="Produto liberado">
                      <select
                        id="ev-product"
                        className="chk-input"
                        value={form.product}
                        onChange={(e) =>
                          // Trocar de produto invalida o plano escolhido (FK por produto).
                          setForm((f) => (f ? { ...f, product: e.target.value, plan_id: "" } : f))
                        }
                      >
                        {SELLABLE_PRODUCTS.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                    </Field>
                    <Field id="ev-plan" label="Plano">
                      <select
                        id="ev-plan"
                        className="chk-input"
                        value={form.plan_id}
                        onChange={(e) => setForm((f) => (f ? { ...f, plan_id: e.target.value } : f))}
                      >
                        <option value="" disabled>Escolha…</option>
                        {plansForProduct.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                      {plansForProduct.length === 0 && (
                        <p className="mt-1.5 text-xs" style={MUTED}>
                          Nenhum plano cadastrado para este produto.
                        </p>
                      )}
                    </Field>
                  </div>
                )}
              </Section>

              <Section
                step={3}
                title="Dados do evento"
                hint="Aparecem acima do formulário no checkout. Deixe vazio se não for evento com data."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="ev-start" label="Início">
                    <input id="ev-start" type="datetime-local" className="chk-input"
                           value={form.eventStart}
                           onChange={(e) => setForm((f) => (f ? { ...f, eventStart: e.target.value } : f))} />
                  </Field>
                  <Field id="ev-end" label="Término">
                    <input id="ev-end" type="datetime-local" className="chk-input"
                           value={form.eventEnd}
                           onChange={(e) => setForm((f) => (f ? { ...f, eventEnd: e.target.value } : f))} />
                  </Field>
                </div>
                <Field id="ev-local" label="Local">
                  <textarea id="ev-local" className="chk-input" rows={2}
                            value={form.eventLocation} placeholder="Endereço completo"
                            onChange={(e) => setForm((f) => (f ? { ...f, eventLocation: e.target.value } : f))} />
                </Field>
              </Section>

              <Section step={4} title="Pagamento">
                <div>
                  <span className="chk-label">Meios aceitos</span>
                  {/* Os mesmos botões que o comprador vê no checkout. */}
                  <div className="grid grid-cols-3 gap-2">
                    {ALL_METHODS.map((m) => {
                      const on = form.paymentMethods.includes(m);
                      return (
                        <button key={m} type="button" className="chk-method" data-active={on}
                                onClick={() => toggleMethod(m)}>
                          {on && <Check className="h-3.5 w-3.5 shrink-0" />}
                          <span>{PAYMENT_METHOD_LABELS[m]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {form.paymentMethods.includes("credit_card") && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field id="ev-maxinst" label="Máximo de parcelas">
                      <input id="ev-maxinst" className="chk-input" value={form.maxInstallments}
                             inputMode="numeric" placeholder="12"
                             onChange={(e) =>
                               setForm((f) =>
                                 f ? { ...f, maxInstallments: e.target.value.replace(/\D/g, "") } : f,
                               )
                             } />
                    </Field>
                    <Field id="ev-free" label="Parcelas sem juros">
                      <input id="ev-free" className="chk-input" value={form.interestFree}
                             inputMode="numeric" placeholder="1"
                             onChange={(e) =>
                               setForm((f) =>
                                 f ? { ...f, interestFree: e.target.value.replace(/\D/g, "") } : f,
                               )
                             } />
                    </Field>
                    <Field id="ev-interest" label="Juros ao mês (%)">
                      <input id="ev-interest" className="chk-input" value={form.monthlyInterest}
                             inputMode="decimal" placeholder="2.92"
                             onChange={(e) =>
                               setForm((f) =>
                                 f
                                   ? {
                                       ...f,
                                       monthlyInterest: e.target.value
                                         .replace(/[^\d.,]/g, "")
                                         .replace(",", "."),
                                     }
                                   : f,
                               )
                             } />
                    </Field>
                  </div>
                )}
              </Section>

              <Section step={5} title="Quantidade">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="ev-maxqty" label="Máximo por compra">
                    <input id="ev-maxqty" className="chk-input" value={form.maxQuantity}
                           inputMode="numeric" placeholder="1"
                           onChange={(e) =>
                             setForm((f) =>
                               f ? { ...f, maxQuantity: e.target.value.replace(/\D/g, "") } : f,
                             )
                           } />
                    <p className="mt-1.5 text-xs" style={MUTED}>1 esconde o seletor no checkout.</p>
                  </Field>
                  <Field id="ev-qtylabel" label="Rótulo">
                    <input id="ev-qtylabel" className="chk-input" value={form.quantityLabel}
                           placeholder="Quantidade de ingressos"
                           onChange={(e) => setForm((f) => (f ? { ...f, quantityLabel: e.target.value } : f))} />
                  </Field>
                </div>
              </Section>

              <div className="chk-fill flex items-center gap-2.5 px-4 py-3">
                <Switch id="ev-active" className={SWITCH_BRAND} checked={form.is_active}
                        onCheckedChange={(v) => setForm((f) => (f ? { ...f, is_active: v } : f))} />
                <label htmlFor="ev-active" className="cursor-pointer text-sm font-medium">
                  Evento ativo (o link aceita pagamentos)
                </label>
              </div>

              <DialogFooter className="gap-2">
                <button type="button" className="chk-btn" onClick={() => setForm(null)}>
                  Cancelar
                </button>
                <button type="submit" className="chk-cta chk-cta--auto" disabled={saveOffer.isPending}>
                  <span className="flex items-center gap-2">
                    {saveOffer.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    {form.id ? "Salvar" : "Criar evento"}
                  </span>
                </button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <OrdersDialog offer={ordersFor} onClose={() => setOrdersFor(null)} />
      <CouponsDialog offer={couponsFor} onClose={() => setCouponsFor(null)} />
    </div>
  );
}

/**
 * Bloco do formulário: cartão com cabeçalho cinza, numeração amarela e título
 * em caixa alta — o mesmo ritmo das seções do checkout ("FORMAS DE PAGAMENTO").
 */
function Section({
  step,
  title,
  hint,
  children,
}: {
  step: number;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="chk-card overflow-hidden">
      <header className="flex items-center gap-2.5 border-b px-4 py-2.5"
              style={{ background: "var(--chk-fill)", borderColor: "var(--chk-border)" }}>
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
              style={{ background: BRAND_YELLOW, color: INK_ON_YELLOW }}>
          {step}
        </span>
        <div className="min-w-0">
          <h3 className="chk-section-title">{title}</h3>
          {hint && <p className="mt-0.5 text-xs" style={MUTED}>{hint}</p>}
        </div>
      </header>
      <div className="space-y-4 p-4">{children}</div>
    </section>
  );
}

function Field({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="chk-label">{label}</label>
      {children}
    </div>
  );
}

// ── Cupons ──────────────────────────────────────────────────────────────────
function CouponsDialog({
  offer,
  onClose,
}: {
  offer: CheckoutOfferAdmin | null;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const couponsQuery = useOfferCoupons(offer?.id ?? null);
  const saveCoupon = useSaveCoupon();
  const deleteCoupon = useDeleteCoupon();

  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");
  const [maxUses, setMaxUses] = useState("");

  const add = () => {
    if (!offer) return;
    const numeric = type === "percent" ? Number(value) : parseBrlToCents(value);
    if (!code.trim() || !numeric || numeric <= 0) {
      toast({ title: "Informe código e valor do desconto.", variant: "destructive" });
      return;
    }
    if (type === "percent" && numeric > 100) {
      toast({ title: "Percentual não pode passar de 100.", variant: "destructive" });
      return;
    }
    saveCoupon.mutate(
      {
        offer_id: offer.id,
        code,
        discount_type: type,
        discount_value: numeric,
        max_uses: maxUses ? Number.parseInt(maxUses, 10) : null,
        valid_until: null,
        is_active: true,
      },
      {
        onSuccess: () => {
          setCode("");
          setValue("");
          setMaxUses("");
          toast({ title: "Cupom criado." });
        },
        onError: (err) => {
          const msg = (err as { message?: string }).message ?? "Erro ao salvar.";
          toast({
            title: msg.includes("duplicate") ? "Já existe esse código neste evento." : msg,
            variant: "destructive",
          });
        },
      },
    );
  };

  const coupons = couponsQuery.data ?? [];

  return (
    <Dialog open={offer !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="brl-checkout chk-dialog max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">Cupons · {offer?.name}</DialogTitle>
          <DialogDescription className="text-[13px]" style={MUTED}>
            O desconto é aplicado no servidor. O checkout só recebe o código digitado.
          </DialogDescription>
        </DialogHeader>

        <div className="chk-card space-y-4 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="cp-code" label="Código">
              <input id="cp-code" className="chk-input" value={code} placeholder="PRIMEIRALOTE"
                     onChange={(e) => setCode(e.target.value.toUpperCase())} />
            </Field>
            <Field id="cp-type" label="Tipo">
              <select id="cp-type" className="chk-input" value={type}
                      onChange={(e) => setType(e.target.value as "percent" | "fixed")}>
                <option value="percent">Percentual (%)</option>
                <option value="fixed">Valor fixo (R$)</option>
              </select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="cp-value" label={type === "percent" ? "Desconto (%)" : "Desconto (R$)"}>
              <input id="cp-value" className="chk-input" value={value} inputMode="numeric"
                     placeholder={type === "percent" ? "10" : "0,00"}
                     onChange={(e) =>
                       setValue(
                         type === "percent"
                           ? e.target.value.replace(/\D/g, "")
                           : maskBrl(e.target.value),
                       )
                     } />
            </Field>
            <Field id="cp-uses" label="Limite de usos">
              <input id="cp-uses" className="chk-input" value={maxUses} inputMode="numeric"
                     placeholder="vazio = ilimitado"
                     onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ""))} />
            </Field>
          </div>

          <button type="button" className="chk-cta" onClick={add} disabled={saveCoupon.isPending}>
            <span className="flex items-center justify-center gap-2">
              {saveCoupon.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Adicionar cupom
            </span>
          </button>
        </div>

        {couponsQuery.isLoading && (
          <div className="flex justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin" style={MUTED} />
          </div>
        )}

        {!couponsQuery.isLoading && coupons.length === 0 && (
          <p className="py-6 text-center text-sm" style={MUTED}>Nenhum cupom ainda.</p>
        )}

        <div className="space-y-2">
          {coupons.map((c) => (
            <div key={c.id}
                 className="flex items-center justify-between gap-2 rounded border px-3 py-2 text-sm"
                 style={{ borderColor: "var(--chk-border)" }}>
              <div className="min-w-0">
                <p className="font-mono font-bold">{c.code}</p>
                <p className="text-xs" style={MUTED}>
                  {c.discount_type === "percent"
                    ? `${c.discount_value}% de desconto`
                    : `${formatBrl(c.discount_value)} de desconto`}
                  {" · "}
                  {c.max_uses ? `${c.used_count}/${c.max_uses} usos` : `${c.used_count} usos`}
                </p>
              </div>
              <button type="button" className="chk-btn chk-btn--sm"
                      onClick={() => offer && deleteCoupon.mutate({ id: c.id, offer_id: offer.id })}
                      aria-label={`Excluir cupom ${c.code}`}>
                <Trash2 className="h-3.5 w-3.5" style={{ color: "var(--chk-danger)" }} />
              </button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Clientes ────────────────────────────────────────────────────────────────
/**
 * Quem comprou o quê.
 *
 * A pergunta que esta tela responde é comercial ("quem são os clientes do
 * IRON?"), não contábil — o extrato de uma oferta específica continua no
 * diálogo de vendas do evento.
 *
 * O sinal que merece destaque é PAGO SEM ACESSO: pedido com `paid_at` e sem
 * `granted_at` é alguém que pagou e não recebeu nada. Antes isso só aparecia
 * lendo o log da edge function.
 */
function BuyersView() {
  const buyersQuery = useCheckoutBuyers();
  const [query, setQuery] = useState("");
  const [onlyPaid, setOnlyPaid] = useState(true);
  const [offerFilter, setOfferFilter] = useState("");

  const all = useMemo(() => buyersQuery.data ?? [], [buyersQuery.data]);

  // As ofertas que de fato têm compra — filtrar por uma oferta sem venda
  // nenhuma só produziria tela vazia.
  const offerOptions = useMemo(() => {
    const seen = new Map<string, string>();
    all.forEach((b) => seen.set(b.offer_id, b.offer_name));
    return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [all]);

  const rows = useMemo(
    () => filterBuyers(all, { query, onlyPaid, offerId: offerFilter }),
    [all, query, onlyPaid, offerFilter],
  );

  const paid = rows.filter((b) => b.status === "paid");
  const revenue = paid.reduce((sum, b) => sum + b.amount_cents, 0);
  const semAcesso = paid.filter((b) => !b.granted_at);
  // Acesso concedido, mas o e-mail não saiu. Para quem JÁ era cliente isso é
  // irrelevante (tem senha). Para quem acabou de comprar é bloqueio total: a
  // conta nasce com senha aleatória descartada, e as duas portas — magic link
  // e "esqueci minha senha" — dependem do mesmo provedor de e-mail.
  const semEmail = rows.filter(emailNaoEntregue);

  if (buyersQuery.isLoading) {
    return (
      <div className="chk-card flex justify-center p-14">
        <Loader2 className="h-6 w-6 animate-spin" style={MUTED} />
      </div>
    );
  }

  if (buyersQuery.isError) {
    return (
      <div className="chk-card flex items-start gap-2 p-4 text-sm" style={{ color: "var(--chk-danger)" }}>
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>Não foi possível carregar os clientes.</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="chk-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={MUTED} />
            <input
              className="chk-input pl-8"
              value={query}
              placeholder="Nome, e-mail, telefone ou CPF"
              aria-label="Buscar cliente"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="chk-input w-auto"
            value={offerFilter}
            aria-label="Filtrar por evento"
            onChange={(e) => setOfferFilter(e.target.value)}
          >
            <option value="">Todos os eventos</option>
            {offerOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>

          <label className="flex shrink-0 items-center gap-2 text-sm">
            <Switch checked={onlyPaid} onCheckedChange={setOnlyPaid} />
            Só pagos
          </label>

          <button
            type="button"
            className="chk-btn shrink-0"
            disabled={rows.length === 0}
            onClick={() => downloadCsv("clientes-checkout.csv", buyersToCsv(rows, productLabel))}
          >
            <Download className="h-4 w-4" />
            Exportar
          </button>
        </div>

        <p className="mt-3 text-sm" style={MUTED}>
          {paid.length} compra{paid.length === 1 ? "" : "s"} paga{paid.length === 1 ? "" : "s"}
          {" · "}
          <strong style={{ color: "var(--chk-text)" }}>{formatBrl(revenue)}</strong>
          {!onlyPaid && rows.length !== paid.length && (
            <> · {rows.length - paid.length} tentativa(s) sem pagamento</>
          )}
        </p>
      </div>

      {semAcesso.length > 0 && (
        <div className="chk-card flex items-start gap-2 p-4 text-sm"
             style={{ color: "var(--chk-danger)" }}>
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>{semAcesso.length} compra(s) paga(s) sem acesso liberado.</strong>{" "}
            O pagamento entrou e a liberação não concluiu — verifique antes que o cliente cobre.
          </span>
        </div>
      )}

      {semEmail.length > 0 && (
        <div className="chk-card flex items-start gap-2 p-4 text-sm"
             style={{ color: "var(--chk-danger)" }}>
          <MailWarning className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>{semEmail.length} compra(s) liberada(s) sem o e-mail de acesso.</strong>{" "}
            O cliente pagou e tem o produto, mas não recebeu o link. Se for conta nova,
            ele não consegue entrar sozinho — reenvie ou ligue.
          </span>
        </div>
      )}

      {rows.length === 0 && (
        <div className="chk-card p-14 text-center" style={{ borderStyle: "dashed" }}>
          <Users className="mx-auto mb-3 h-10 w-10" style={{ color: "var(--chk-border)" }} />
          <p className="font-bold">Nenhum cliente por aqui</p>
          <p className="mt-1 text-sm" style={MUTED}>
            {all.length === 0
              ? "Ainda não houve compra em nenhum evento."
              : "Nenhuma compra bate com o filtro."}
          </p>
        </div>
      )}

      {rows.map((b) => (
        <BuyerCard key={b.id} buyer={b} />
      ))}
    </div>
  );
}

function BuyerCard({ buyer: b }: { buyer: CheckoutBuyer }) {
  const pagoSemAcesso = b.status === "paid" && !b.granted_at;

  return (
    <div className="chk-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{b.buyer_name}</h3>
            <StatusBadge status={b.status} />
            {b.status === "paid" &&
              (b.granted_at ? (
                <span className="chk-chip"
                      style={{ background: "rgba(15,138,61,.1)", color: "var(--chk-success)" }}>
                  acesso liberado
                </span>
              ) : (
                <span className="chk-chip"
                      style={{ background: "rgba(192,57,43,.08)", color: "var(--chk-danger)" }}>
                  sem acesso
                </span>
              ))}
            {emailNaoEntregue(b) && (
              <span className="chk-chip" title={b.email_error ?? undefined}
                    style={{ background: "rgba(192,57,43,.08)", color: "var(--chk-danger)" }}>
                e-mail não entregue
              </span>
            )}
          </div>

          <p className="mt-1 truncate text-sm" style={MUTED}>
            {b.buyer_email}
            {b.buyer_phone && <> · {b.buyer_phone}</>}
            {b.buyer_document && <> · {b.buyer_document}</>}
          </p>

          {/* O que ele levou: o evento e, abertos, os produtos que a compra
              libera — num programa, o nome da oferta sozinho não diz. */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="chk-chip">{b.offer_name}</span>
            {b.products.map((prod) => (
              <span key={prod} className="chk-chip"
                    style={{ background: "var(--chk-fill)", color: "var(--chk-muted)" }}>
                {productLabel(prod)}
              </span>
            ))}
            {b.coupon_code && <span className="chk-chip">cupom {b.coupon_code}</span>}
          </div>

          {b.company_name && (
            <p className="mt-1.5 text-xs" style={MUTED}>
              Empresa: {b.company_name}
            </p>
          )}

          {/* O que a pessoa respondeu no formulário da LP. Fechado por padrão
              porque varia de 2 a 10 campos e faria o card perder a leitura —
              mas é dado de venda, não detalhe técnico, então fica no card e
              não escondido num diálogo. */}
          {b.lp_answers && Object.keys(b.lp_answers).length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-bold" style={MUTED}>
                Respostas da LP ({Object.keys(b.lp_answers).length})
              </summary>
              <dl className="mt-1.5 grid gap-x-3 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
                {Object.entries(b.lp_answers).map(([k, v]) => (
                  <Fragment key={k}>
                    <dt className="font-semibold" style={MUTED}>{k}</dt>
                    <dd className="break-words">{Array.isArray(v) ? v.join(", ") : v}</dd>
                  </Fragment>
                ))}
              </dl>
            </details>
          )}
        </div>

        <div className="shrink-0 text-right">
          <p className="font-bold">{formatBrl(b.amount_cents)}</p>
          <p className="text-xs" style={MUTED}>
            {b.quantity > 1 && <>{b.quantity}× · </>}
            {PAYMENT_METHOD_LABELS[b.payment_method as PaymentMethod] ?? b.payment_method}
          </p>
          <p className="mt-1 text-xs" style={MUTED}>
            {b.paid_at
              ? `pago em ${new Date(b.paid_at).toLocaleDateString("pt-BR")}`
              : `aberto em ${new Date(b.created_at).toLocaleDateString("pt-BR")}`}
          </p>
          {pagoSemAcesso && (
            <p className="mt-1 text-xs font-bold" style={{ color: "var(--chk-danger)" }}>
              liberação pendente
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Vendas ──────────────────────────────────────────────────────────────────
function OrdersDialog({
  offer,
  onClose,
}: {
  offer: CheckoutOfferAdmin | null;
  onClose: () => void;
}) {
  const ordersQuery = useOfferOrders(offer?.id ?? null);
  const orders = ordersQuery.data ?? [];
  const paid = orders.filter((o) => o.status === "paid");
  const total = paid.reduce((sum, o) => sum + o.amount_cents, 0);

  return (
    <Dialog open={offer !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="brl-checkout chk-dialog max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">Vendas · {offer?.name}</DialogTitle>
          <DialogDescription className="text-[13px]" style={MUTED}>
            {paid.length} pago{paid.length === 1 ? "" : "s"} · {formatBrl(total)} arrecadado
          </DialogDescription>
        </DialogHeader>

        {ordersQuery.isLoading && (
          <div className="flex justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin" style={MUTED} />
          </div>
        )}

        {!ordersQuery.isLoading && orders.length === 0 && (
          <p className="py-10 text-center text-sm" style={MUTED}>
            Nenhuma tentativa de compra ainda.
          </p>
        )}

        {orders.length > 0 && (
          // A mesma tabela do "RESUMO DA COMPRA" do checkout.
          <div className="chk-summary">
            <div className="chk-summary-head">
              <span>Comprador</span>
              <span>Valor</span>
            </div>
            {orders.map((o) => (
              <div key={o.id} className="chk-summary-row items-center">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{o.buyer_name}</p>
                  <p className="truncate text-xs" style={MUTED}>{o.buyer_email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="text-xs" style={MUTED}>
                    {new Date(o.created_at).toLocaleDateString("pt-BR")}
                  </span>
                  <span className="font-semibold">{formatBrl(o.amount_cents)}</span>
                  <StatusBadge status={o.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; bg: string; color: string }> = {
    paid: { label: "pago", bg: "rgba(15,138,61,.1)", color: "var(--chk-success)" },
    pending: { label: "aguardando", bg: "rgba(180,83,9,.12)", color: "#B45309" },
    failed: { label: "falhou", bg: "rgba(192,57,43,.08)", color: "var(--chk-danger)" },
    canceled: { label: "cancelado", bg: "var(--chk-fill)", color: "var(--chk-muted)" },
    expired: { label: "expirado", bg: "var(--chk-fill)", color: "var(--chk-muted)" },
  };
  const s = map[status] ?? { label: status, bg: "var(--chk-fill)", color: "var(--chk-muted)" };
  return (
    <span className="rounded-full px-2 py-0.5 text-[11px] font-bold"
          style={{ background: s.bg, color: s.color }}>
      {s.label}
    </span>
  );
}
