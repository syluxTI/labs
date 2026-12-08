/**
 * Checkout público. É a página que as LPs externas linkam:
 * https://app.brllabs.../checkout/<slug-da-oferta>
 *
 * Réplica fiel do layout do checkout que hoje roda na Eduzz para o BRL Salus,
 * bloco a bloco e na mesma ordem: pill do país, faixa do timer, cabeçalho
 * centrado com o preço grande em verde, cupom, quantidade, caixas de data/local,
 * formulário ("Nome Completo ou Razão Social", "CPF ou CNPJ", DDI + Celular),
 * formas de pagamento, campos do cartão com parcelas no formato "12x R$ 39,69 *",
 * resumo em duas tabelas ("Produto" e "Forma de Pagamento | Valor"), CTA, e o
 * rodapé com a nota de juros, selos e links. A primária azul deles vira o
 * amarelo abacaxi da marca; o verde de preço/segurança fica, como é praxe.
 *
 * Diferenças deliberadas (nada de UI de mentira):
 *  - a pill do país é estática (só operamos BR — dropdown falso é pior);
 *  - sem checkbox "usar dados nas próximas compras" (não guardamos cartão);
 *  - o timer existe (15 min, igual ao original) mas é APENAS visual — não há
 *    reserva real; o que expira de verdade é o QR do Pix, depois do pedido.
 *
 * DUAS REGRAS QUE ESTA TELA NÃO QUEBRA:
 *  - Nenhum valor é calculado aqui. Todo número exibido veio de `checkout-quote`,
 *    e a cobrança refaz a mesma conta no servidor.
 *  - O número do cartão não passa pelo nosso servidor: é tokenizado no browser,
 *    direto na pagar.me, e só o token segue adiante.
 */
// Fonte medida no checkout original — carrega só neste chunk (lazy route).
import "@fontsource/open-sans/400.css";
import "@fontsource/open-sans/600.css";
import "@fontsource/open-sans/700.css";
import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Barcode,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Ticket,
} from "lucide-react";
// Bandeiras aceitas — SVGs de aceitação, pacote MIT. Import pelos subpaths de
// cada bandeira: o barrel da raiz derrota o tree-shaking e arrasta TODAS as
// bandeiras pro chunk (medido: 713KB vs ~30KB assim).
import { AmericanExpressFlatRoundedIcon } from "react-svg-credit-card-payment-icons/americanexpress";
import { DinersClubFlatRoundedIcon } from "react-svg-credit-card-payment-icons/dinersclub";
import { EloFlatRoundedIcon } from "react-svg-credit-card-payment-icons/elo";
import { HipercardFlatRoundedIcon } from "react-svg-credit-card-payment-icons/hipercard";
import { MastercardFlatRoundedIcon } from "react-svg-credit-card-payment-icons/mastercard";
import { VisaFlatRoundedIcon } from "react-svg-credit-card-payment-icons/visa";
import { tokenizeCard } from "@/lib/pagarme-tokenize";
import {
  formatBrl,
  PAYMENT_LABELS,
  useCheckoutOffer,
  useCreateOrder,
  useOrderStatus,
  useQuote,
  type CheckoutOffer,
  type CreatedOrder,
  type PaymentMethod,
} from "@/hooks/useCheckout";
import { SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";

// ── Máscaras ────────────────────────────────────────────────────────────────
/** CPF até 11 dígitos; vira máscara de CNPJ quando o 12º chega. */
const maskCpfCnpj = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return d
    .replace(/(\d{2})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1/$2")
    .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
};

const maskPhone = (v: string) => {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d.length <= 10
    ? d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, "$1-$2")
    : d.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, "$1-$2");
};

const maskCard = (v: string) => v.replace(/\D/g, "").slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");
const maskExpiry = (v: string) => v.replace(/\D/g, "").slice(0, 4).replace(/(\d{2})(\d)/, "$1/$2");

function formatDateTime(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function useCountdown(expiresAt: string | null | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);

  return useMemo(() => {
    if (!expiresAt) return null;
    const diff = new Date(expiresAt).getTime() - now;
    if (Number.isNaN(diff)) return null;
    if (diff <= 0) return "expirado";
    const m = Math.floor(diff / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    return `${m}:${String(s).padStart(2, "0")}`;
  }, [expiresAt, now]);
}

const METHOD_ICON: Record<PaymentMethod, typeof CreditCard> = {
  credit_card: CreditCard,
  pix: QrCode,
  boleto: Barcode,
};

const MUTED = { color: "var(--chk-muted)" } as const;
const INK = { color: "var(--chk-text)" } as const;

/** Duração da faixa de reserva, igual à do layout original. Só visual. */
const RESERVE_MINUTES = 15;

/**
 * Parâmetros que o PRÓPRIO checkout consome. Tudo que não estiver aqui é
 * tratado como resposta do formulário da LP.
 *
 * O servidor descarta estes de novo (RESERVED_KEYS em _shared/lp-answers.ts) —
 * a lista aqui evita a viagem, a de lá é que garante.
 */
const CHECKOUT_OWN_PARAMS = new Set(["name", "email", "tel"]);

export default function CheckoutPage() {
  const { offerSlug } = useParams<{ offerSlug: string }>();
  const [searchParams] = useSearchParams();
  const offerQuery = useCheckoutOffer(offerSlug);
  const createOrder = useCreateOrder();
  const offer = offerQuery.data?.offer;

  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [installments, setInstallments] = useState(1);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [showCoupon, setShowCoupon] = useState(false);

  // Timer de "reserva" do topo — cosmético, como no original (reseta ao
  // recarregar). O que expira de verdade é o QR do Pix, depois do pedido.
  const [reserveIso] = useState(() => new Date(Date.now() + RESERVE_MINUTES * 60_000).toISOString());
  const reserve = useCountdown(reserveIso);

  // A LP externa pode mandar os dados na URL (?name=&email=&tel=). Preenche
  // uma vez, e o comprador ainda pode corrigir.
  const [form, setForm] = useState(() => ({
    name: searchParams.get("name") ?? "",
    email: searchParams.get("email") ?? "",
    emailConfirm: searchParams.get("email") ?? "",
    document: "",
    phone: maskPhone(searchParams.get("tel") ?? ""),
  }));

  // Tudo o mais que a LP colocou na URL são as RESPOSTAS DO FORMULÁRIO DELA
  // (faturamento, nº de funcionários, UTMs…). Viajam junto com o pedido para
  // que o comercial saiba com quem está falando.
  //
  // Capturado uma vez, na montagem: o que vale é o link em que a pessoa chegou.
  // O servidor sanea e limita — daqui não sai nada que decida preço ou acesso.
  const [lpAnswers] = useState<Record<string, string | string[]> | null>(() => {
    const answers: Record<string, string | string[]> = {};
    for (const key of new Set(searchParams.keys())) {
      if (CHECKOUT_OWN_PARAMS.has(key.toLowerCase())) continue;
      const values = searchParams.getAll(key).filter(Boolean);
      if (values.length === 0) continue;
      answers[key] = values.length === 1 ? values[0] : values;
    }
    return Object.keys(answers).length > 0 ? answers : null;
  });
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const [card, setCard] = useState({ number: "", holderName: "", expiry: "", cvv: "" });
  const setCardField = (k: keyof typeof card, v: string) => setCard((c) => ({ ...c, [k]: v }));

  const [order, setOrder] = useState<CreatedOrder | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [tokenizing, setTokenizing] = useState(false);

  // Primeiro meio habilitado vira o padrão, e cartão abre já no parcelamento
  // máximo — o mesmo default do checkout original ("Parcelas: 12x…").
  useEffect(() => {
    if (offer && method === null) {
      const first = offer.payment_methods[0] ?? "pix";
      setMethod(first);
      if (first === "credit_card") setInstallments(offer.max_installments);
    }
  }, [offer, method]);

  const quoteQuery = useQuote(
    offer && method
      ? { slug: offer.slug, quantity, paymentMethod: method, installments, couponCode: appliedCoupon }
      : null,
  );
  const pricing = quoteQuery.data?.pricing;
  const installmentOptions =
    quoteQuery.data?.installmentOptions ?? offerQuery.data?.installmentOptions ?? [];

  const statusQuery = useOrderStatus(order?.status_token ?? null);
  const isPaid = statusQuery.data?.status === "paid";
  const countdown = useCountdown(order?.expires_at);

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2500);
    } catch {
      /* clipboard bloqueado: o texto segue selecionável */
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!offerSlug || !method) return;

    if (form.email.trim().toLowerCase() !== form.emailConfirm.trim().toLowerCase()) {
      setFormError("Os e-mails não conferem.");
      return;
    }

    let cardToken: string | null = null;
    if (method === "credit_card") {
      // Tokeniza SÓ agora: o token da pagar.me vale cerca de 60 segundos.
      setTokenizing(true);
      const result = await tokenizeCard({ ...card });
      setTokenizing(false);
      if (!result.ok) {
        setFormError((result as { error: string }).error);
        return;
      }
      cardToken = (result as { token: string }).token;
    }

    createOrder.mutate(
      {
        offerSlug,
        buyer: { name: form.name, email: form.email, document: form.document, phone: form.phone },
        paymentMethod: method,
        quantity,
        installments,
        couponCode: appliedCoupon,
        cardToken,
        lpAnswers,
      },
      {
        onSuccess: (data) => {
          setOrder(data);
          setCard({ number: "", holderName: "", expiry: "", cvv: "" });
        },
      },
    );
  };

  if (offerQuery.isLoading) {
    return (
      <Shell>
        <div className="chk-card p-8">
          <SkeletonLines lines={2} />
          <SkeletonRows rows={3} rowClassName="h-12" className="mt-6" />
        </div>
      </Shell>
    );
  }

  if (offerQuery.isError || !offer) {
    return (
      <Shell>
        <div className="chk-card p-10 text-center">
          <AlertCircle className="mx-auto mb-4 h-10 w-10" style={{ color: "var(--chk-danger)" }} />
          <h1 className="mb-2 text-lg font-bold">Oferta não encontrada</h1>
          <p className="text-sm" style={MUTED}>
            Este link de pagamento não existe ou não está mais ativo. Fale com quem te enviou.
          </p>
        </div>
      </Shell>
    );
  }

  if (isPaid) {
    return (
      <Shell offer={offer}>
        <div className="chk-card p-8 text-center sm:p-10">
          <CheckCircle2 className="mx-auto mb-4 h-14 w-14" style={{ color: "var(--chk-success)" }} />
          <h1 className="mb-2 text-xl font-bold">Pagamento confirmado!</h1>
          <p className="mb-6 text-sm" style={MUTED}>
            Seu acesso a <strong style={INK}>{offer.name}</strong> já está liberado. O link de
            acesso foi enviado para <strong style={INK}>{form.email}</strong> — abra o e-mail
            para entrar. {/* O acesso viaja SÓ por e-mail: quem paga não prova ser dono do
            endereço, então esta tela nunca recebe credencial de sessão. */}
          </p>
          <a href="/login" className="chk-cta inline-flex items-center justify-center px-8">
            Já tenho acesso — entrar
          </a>
        </div>
      </Shell>
    );
  }

  if (order) {
    return (
      <Shell offer={offer}>
        <div className="chk-card p-6">
          <PaymentInstructions
            order={order}
            countdown={countdown}
            copied={copied}
            onCopy={copy}
            waiting={statusQuery.data?.status === "pending" || !statusQuery.data}
          />
        </div>
      </Shell>
    );
  }

  const eventStart = formatDateTime(offer.event_starts_at);
  const eventEnd = formatDateTime(offer.event_ends_at);
  const hasEventBlock = Boolean(eventStart || offer.event_location);
  const maxOption = installmentOptions[installmentOptions.length - 1];
  // O "à vista" do cabeçalho acompanha quantidade e cupom: usa o total cotado
  // no servidor (netCents), não o preço unitário fixo da oferta. Sem isso,
  // aumentar ingressos mudava só a parcela e o cabeçalho seguia mentindo.
  const avistaCents = pricing?.netCents ?? offer.amount_cents;
  const reserveExpired = reserve === "expirado";
  const anyInterest = installmentOptions.some((o) => o.hasInterest);
  const monthlyRatePct = (Number(offer.monthly_interest) * 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const bigPrice = (cents: number) =>
    (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 });

  return (
    <Shell offer={offer}>
      <form onSubmit={submit} className="chk-card">
        {/* País (estático: só operamos BR) + timer de reserva */}
        <div className="px-5 pb-0 pt-4">
          <div className="mb-3 flex justify-end">
            <span className="chk-country">🇧🇷 Brasil</span>
          </div>
          <div className="chk-timer">
            <p className="chk-timer-count">{reserveExpired ? "00:00" : reserve}</p>
            <p className="chk-timer-label">
              {reserveExpired
                ? "Sua reserva expirou, recarregue a página para continuar"
                : "Sua reserva expira em alguns minutos"}
            </p>
          </div>
        </div>

        {/* ── Cabeçalho: logo à esquerda, coluna de texto alinhada à esquerda
            (medido no original: text-align start, h1 24px/600). ──────────── */}
        <div className="px-6 pb-6 pt-5">
          <div className="flex items-start gap-4">
            {offer.banner_url && (
              <img
                src={offer.banner_url}
                alt=""
                className="h-12 w-auto max-w-[120px] shrink-0 rounded object-contain"
                onError={(e) => { e.currentTarget.style.display = "none"; }}
              />
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold leading-snug" style={{ color: "var(--chk-heading)" }}>
                {offer.name}
              </h1>

              {offer.headline && (
                <p className="mt-1 text-sm" style={MUTED}>{offer.headline}</p>
              )}

              {maxOption && maxOption.installments > 1 ? (
                <>
                  <p className="flex items-baseline gap-1.5">
                    <span className="text-sm" style={INK}>{maxOption.installments}x de R$</span>
                    <span className="chk-price-big">{bigPrice(maxOption.installmentCents)}</span>
                  </p>
                  <p className="mt-0.5 text-sm" style={MUTED}>
                    ou <strong style={INK}>{formatBrl(avistaCents)}</strong> à vista
                  </p>
                </>
              ) : (
                <p className="chk-price-big mt-1">{bigPrice(avistaCents)}</p>
              )}

              <div className="mt-3">
                {!showCoupon ? (
                  <button type="button" onClick={() => setShowCoupon(true)}
                          className="chk-link inline-flex items-center gap-1.5 text-sm">
                    <Ticket className="h-4 w-4" />
                    Possui cupom de desconto?
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      className="chk-input"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Digite o cupom"
                      aria-label="Cupom de desconto"
                    />
                    <button type="button" className="chk-btn h-12 shrink-0"
                            onClick={() => setAppliedCoupon(couponInput.trim() || null)}>
                      Aplicar
                    </button>
                  </div>
                )}
                {appliedCoupon && quoteQuery.isError && (
                  <p className="mt-1.5 text-xs" style={{ color: "var(--chk-danger)" }}>
                    {(quoteQuery.error as Error).message}
                  </p>
                )}
                {appliedCoupon && pricing && pricing.discountCents > 0 && (
                  <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold"
                     style={{ color: "var(--chk-success)" }}>
                    <Check className="h-3.5 w-3.5" />
                    Cupom {appliedCoupon} aplicado — {formatBrl(pricing.discountCents)} de desconto
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        <hr className="chk-divider" />

        {/* ── Quantidade ──────────────────────────────────────────────── */}
        {offer.max_quantity > 1 && (
          <>
            <div className="p-6">
              <label htmlFor="qty" className="chk-label">{offer.quantity_label}</label>
              <select id="qty" className="chk-input" value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}>
                {Array.from({ length: offer.max_quantity }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? "Unidade" : "Unidades"}</option>
                ))}
              </select>
            </div>
            <hr className="chk-divider" />
          </>
        )}

        {/* ── Dados do evento ─────────────────────────────────────────── */}
        {hasEventBlock && (
          <>
            <div className="grid gap-3 p-6 sm:grid-cols-2">
              {eventStart && (
                <div className="chk-fill p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-bold"
                     style={{ color: "var(--chk-accent)" }}>
                    <CalendarDays className="h-4 w-4 shrink-0" />
                    Data e horário do evento
                  </p>
                  <p className="text-sm" style={MUTED}>
                    <strong style={INK}>Início:</strong> {eventStart}
                  </p>
                  {eventEnd && (
                    <p className="mt-1 text-sm" style={MUTED}>
                      <strong style={INK}>Término:</strong> {eventEnd}
                    </p>
                  )}
                </div>
              )}
              {offer.event_location && (
                <div className="chk-fill p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-bold"
                     style={{ color: "var(--chk-accent)" }}>
                    <MapPin className="h-4 w-4 shrink-0" />
                    Local
                  </p>
                  <p className="text-sm leading-relaxed" style={MUTED}>{offer.event_location}</p>
                </div>
              )}
            </div>
            <hr className="chk-divider" />
          </>
        )}

        {/* ── Dados do comprador ──────────────────────────────────────── */}
        <div className="space-y-4 p-6">
          <div>
            <label htmlFor="name" className="chk-label">Nome Completo ou Razão Social</label>
            <input id="name" className="chk-input" value={form.name} required autoComplete="name"
                   placeholder="Digite seu nome completo"
                   onChange={(e) => set("name", e.target.value)} />
          </div>

          <div>
            <label htmlFor="document" className="chk-label">CPF ou CNPJ</label>
            <input id="document" className="chk-input" value={form.document} required
                   inputMode="numeric" placeholder="Digite o CPF ou CNPJ"
                   onChange={(e) => set("document", maskCpfCnpj(e.target.value))} />
          </div>

          <div>
            <label htmlFor="email" className="chk-label">E-mail</label>
            <input id="email" type="email" className="chk-input" value={form.email} required
                   autoComplete="email" placeholder="Digite o e-mail"
                   onChange={(e) => set("email", e.target.value)} />
          </div>

          <div>
            <label htmlFor="emailConfirm" className="chk-label">Confirme seu E-mail</label>
            <input id="emailConfirm" type="email" className="chk-input" value={form.emailConfirm}
                   required placeholder="Confirme o e-mail para receber o conteúdo"
                   onChange={(e) => set("emailConfirm", e.target.value)} />
          </div>

          <div className="grid grid-cols-[110px_1fr] gap-3">
            <div>
              <label htmlFor="ddi" className="chk-label">DDI</label>
              {/* Um país só: uma opção só. Sem dropdown de mentira. */}
              <select id="ddi" className="chk-input" defaultValue="+55">
                <option value="+55">🇧🇷 +55</option>
              </select>
            </div>
            <div>
              <label htmlFor="phone" className="chk-label">Celular</label>
              <input id="phone" className="chk-input" value={form.phone} inputMode="tel"
                     autoComplete="tel" placeholder="Digite o celular"
                     onChange={(e) => set("phone", maskPhone(e.target.value))} />
            </div>
          </div>

          <p className="flex items-center justify-end gap-1.5 text-sm" style={MUTED}>
            <Lock className="h-3.5 w-3.5" style={{ color: "var(--chk-success)" }} />
            Seus dados estão protegidos
          </p>
        </div>

        <hr className="chk-divider" />

        {/* ── Formas de pagamento ─────────────────────────────────────── */}
        <div className="p-6">
          <p className="chk-section-title mb-3">Formas de pagamento</p>
          <div className="grid grid-cols-3 gap-2">
            {offer.payment_methods.map((m) => {
              const Icon = METHOD_ICON[m];
              return (
                <button key={m} type="button" className="chk-method" data-active={method === m}
                        onClick={() => {
                          setMethod(m);
                          setInstallments(m === "credit_card" ? offer.max_installments : 1);
                        }}>
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{PAYMENT_LABELS[m]}</span>
                </button>
              );
            })}
          </div>

          {method === "credit_card" && (
            <div className="mt-5 space-y-4">
              {/* Mesmas seis bandeiras da página original, como ícones. */}
              <div className="flex flex-wrap items-center gap-1.5">
                <VisaFlatRoundedIcon width={38} aria-label="Visa" />
                <MastercardFlatRoundedIcon width={38} aria-label="Mastercard" />
                <EloFlatRoundedIcon width={38} aria-label="Elo" />
                <AmericanExpressFlatRoundedIcon width={38} aria-label="American Express" />
                <HipercardFlatRoundedIcon width={38} aria-label="Hipercard" />
                <DinersClubFlatRoundedIcon width={38} aria-label="Diners Club" />
              </div>

              <div>
                <label htmlFor="cardNumber" className="chk-label">Número do Cartão</label>
                <div className="chk-input-icon">
                  <CreditCard />
                  <input id="cardNumber" className="chk-input" value={card.number} required
                         inputMode="numeric" autoComplete="cc-number"
                         placeholder="1234 4567 8901 2345"
                         onChange={(e) => setCardField("number", maskCard(e.target.value))} />
                </div>
              </div>

              <div>
                <label htmlFor="cardHolder" className="chk-label">Nome impresso no cartão</label>
                <input id="cardHolder" className="chk-input" value={card.holderName} required
                       autoComplete="cc-name" placeholder="Nome como está no cartão"
                       onChange={(e) => setCardField("holderName", e.target.value.toUpperCase())} />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cardExpiry" className="chk-label">Validade</label>
                  <input id="cardExpiry" className="chk-input" value={card.expiry} required
                         inputMode="numeric" autoComplete="cc-exp" placeholder="MM/AA"
                         onChange={(e) => setCardField("expiry", maskExpiry(e.target.value))} />
                </div>
                <div>
                  <label htmlFor="cardCvv" className="chk-label">Código de segurança</label>
                  <input id="cardCvv" className="chk-input" value={card.cvv} required
                         inputMode="numeric" autoComplete="cc-csc" placeholder="123"
                         onChange={(e) => setCardField("cvv", e.target.value.replace(/\D/g, "").slice(0, 4))} />
                </div>
              </div>

              {offer.max_installments > 1 && (
                <div>
                  <label htmlFor="installments" className="chk-label">Parcelas</label>
                  {/* Formato terso do original: "12x R$ 39,69 *" — o asterisco
                      remete à nota de juros abaixo do cartão. */}
                  <select id="installments" className="chk-input" value={installments}
                          onChange={(e) => setInstallments(Number(e.target.value))}>
                    {installmentOptions.map((o) => (
                      <option key={o.installments} value={o.installments}>
                        {o.installments}x {formatBrl(o.installmentCents)}{o.hasInterest ? " *" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </div>

        <hr className="chk-divider" />

        {/* ── Resumo: duas tabelas, como no original ──────────────────── */}
        <div className="p-6">
          <p className="chk-section-title mb-3">Resumo da compra</p>

          {quoteQuery.isLoading && !pricing ? (
            <p className="flex items-center gap-2 text-sm" style={MUTED}>
              <Loader2 className="h-4 w-4 animate-spin" /> Calculando…
            </p>
          ) : pricing ? (
            <>
              <div className="chk-summary">
                <div className="chk-summary-head"><span>Produto</span></div>
                <div className="chk-summary-row">
                  <span className="flex min-w-0 items-center gap-2">
                    {offer.banner_url && (
                      <img src={offer.banner_url} alt=""
                           className="h-6 w-6 shrink-0 rounded object-contain"
                           onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    )}
                    <span className="truncate">
                      {offer.name}{pricing.quantity > 1 ? ` × ${pricing.quantity}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0">{formatBrl(pricing.subtotalCents)}</span>
                </div>
                {pricing.discountCents > 0 && (
                  <div className="chk-summary-row" style={{ color: "var(--chk-success)" }}>
                    <span>Cupom {appliedCoupon}</span>
                    <span>− {formatBrl(pricing.discountCents)}</span>
                  </div>
                )}
              </div>

              <div className="chk-summary mt-3">
                <div className="chk-summary-head">
                  <span>Forma de Pagamento</span>
                  <span>Valor</span>
                </div>
                <div className="chk-summary-row">
                  <span>{method ? PAYMENT_LABELS[method] : "—"}</span>
                  <span className="font-semibold">
                    {pricing.installments > 1
                      ? `${pricing.installments}x de ${formatBrl(pricing.installmentCents)}`
                      : formatBrl(pricing.totalCents)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm" style={MUTED}>—</p>
          )}

          {(formError || createOrder.isError) && (
            <div className="mt-4 flex items-start gap-2 rounded p-3 text-sm"
                 style={{ background: "rgba(192,57,43,.07)", color: "var(--chk-danger)" }}>
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError ?? (createOrder.error as Error).message}</span>
            </div>
          )}

          <button type="submit" className="chk-cta mt-10"
                  disabled={createOrder.isPending || tokenizing || !pricing}>
            {createOrder.isPending || tokenizing ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                {tokenizing ? "Validando cartão…" : "Processando…"}
              </span>
            ) : (
              offer.cta_label
            )}
          </button>
        </div>
      </form>

      {/* Nota de juros — fora do cartão, como no original. */}
      {anyInterest && (
        <p className="mt-4 text-center text-xs" style={MUTED}>
          *Sua compra possui acréscimo de até {monthlyRatePct}% a.m para pagamento parcelado.
        </p>
      )}
    </Shell>
  );
}

// ── Instruções de pagamento ────────────────────────────────────────────────
function PaymentInstructions({
  order, countdown, copied, onCopy, waiting,
}: {
  order: CreatedOrder;
  countdown: string | null;
  copied: string | null;
  onCopy: (text: string, key: string) => void;
  waiting: boolean;
}) {
  if (order.payment_method === "pix") {
    return (
      <div>
        <h1 className="mb-1 text-lg font-bold">Pague com Pix para liberar o acesso</h1>
        <p className="mb-5 text-sm" style={MUTED}>
          {order.offer_name} · <strong style={INK}>{formatBrl(order.pricing.totalCents)}</strong>
          {countdown && countdown !== "expirado" && (
            <> · expira em <strong style={INK}>{countdown}</strong></>
          )}
        </p>

        {countdown === "expirado" ? <ExpiredNotice /> : (
          <>
            {order.qr_code_url && (
              <div className="mb-5 flex justify-center">
                <img src={order.qr_code_url} alt="QR code do Pix"
                     className="h-56 w-56 rounded border bg-white p-2"
                     style={{ borderColor: "var(--chk-border)" }}
                     onError={(e) => { e.currentTarget.style.display = "none"; }} />
              </div>
            )}
            <p className="chk-label">Pix copia e cola</p>
            <div className="chk-fill mb-3 max-h-24 overflow-y-auto break-all p-3 font-mono text-xs">
              {order.qr_code}
            </div>
            <button type="button" className="chk-cta" onClick={() => onCopy(order.qr_code ?? "", "pix")}>
              <span className="flex items-center justify-center gap-2">
                {copied === "pix" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied === "pix" ? "Código copiado!" : "Copiar código Pix"}
              </span>
            </button>
            <WaitingNotice waiting={waiting} />
          </>
        )}
      </div>
    );
  }

  if (order.payment_method === "boleto") {
    return (
      <div>
        <h1 className="mb-1 text-lg font-bold">Boleto gerado</h1>
        <p className="mb-5 text-sm" style={MUTED}>
          {order.offer_name} · <strong style={INK}>{formatBrl(order.pricing.totalCents)}</strong>
        </p>

        {order.boleto_url && (
          <a href={order.boleto_url} target="_blank" rel="noreferrer"
             className="chk-cta mb-3 inline-flex items-center justify-center">
            Abrir boleto
          </a>
        )}

        {order.boleto_line && (
          <>
            <p className="chk-label">Linha digitável</p>
            <div className="chk-fill mb-3 break-all p-3 font-mono text-xs">{order.boleto_line}</div>
            <button type="button" className="chk-btn w-full justify-center"
                    onClick={() => onCopy(order.boleto_line ?? "", "boleto")}>
              {copied === "boleto" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied === "boleto" ? "Linha copiada!" : "Copiar linha digitável"}
            </button>
          </>
        )}

        <p className="mt-5 text-center text-xs" style={MUTED}>
          O boleto leva de 1 a 3 dias úteis para compensar. Assim que o pagamento for confirmado,
          seu acesso é liberado e você recebe um e-mail.
        </p>
      </div>
    );
  }

  return (
    <div className="py-6 text-center">
      <Loader2 className="mx-auto mb-4 h-10 w-10 animate-spin" style={MUTED} />
      <h1 className="mb-2 text-lg font-bold">Processando seu pagamento</h1>
      <p className="text-sm" style={MUTED}>
        {order.offer_name} · <strong style={INK}>{formatBrl(order.pricing.totalCents)}</strong>
        {order.pricing.installments > 1 && (
          <> em {order.pricing.installments}x de {formatBrl(order.pricing.installmentCents)}</>
        )}
      </p>
      <p className="mt-4 text-xs" style={MUTED}>
        Não feche esta página. A confirmação costuma levar alguns segundos.
      </p>
    </div>
  );
}

function WaitingNotice({ waiting }: { waiting: boolean }) {
  if (!waiting) return null;
  return (
    <>
      <p className="mt-5 flex items-center justify-center gap-2 text-sm" style={MUTED}>
        <Loader2 className="h-4 w-4 animate-spin" />
        Aguardando confirmação do pagamento…
      </p>
      <p className="mt-2 text-center text-xs" style={MUTED}>
        Assim que o pagamento cair, esta página libera seu acesso automaticamente.
      </p>
    </>
  );
}

function ExpiredNotice() {
  return (
    <div className="rounded p-4 text-sm" style={{ background: "rgba(192,57,43,.07)" }}>
      <p className="font-semibold" style={{ color: "var(--chk-danger)" }}>Este código Pix expirou.</p>
      <p className="mt-1" style={MUTED}>Recarregue a página para gerar um novo.</p>
    </div>
  );
}

// ── Layout ──────────────────────────────────────────────────────────────────
function Shell({
  children,
  offer,
}: {
  children: React.ReactNode;
  offer?: Pick<CheckoutOffer, "seller_name" | "support_email" | "description">;
}) {
  return (
    <div className="brl-checkout min-h-screen px-4 py-8">
      {/* Duas colunas em telas largas: checkout à esquerda, "Oferecido por"
          à direita. Empilha no mobile. */}
      <div className="mx-auto flex max-w-[982px] flex-col gap-5 lg:flex-row lg:items-start lg:justify-center">
        <div className="w-full min-w-0 lg:w-[640px] lg:shrink-0">{children}</div>

        {offer?.seller_name && (
          <aside className="chk-card w-full p-5 text-sm lg:w-[322px] lg:shrink-0">
            <p className="mb-1 text-xs" style={MUTED}>Oferecido por:</p>
            <p className="font-bold">{offer.seller_name}</p>
            {offer.support_email && (
              <p className="mt-0.5 break-all text-xs" style={MUTED}>{offer.support_email}</p>
            )}
            {offer.description && (
              <>
                <hr className="chk-divider my-3" />
                <p className="text-xs leading-relaxed" style={MUTED}>{offer.description}</p>
              </>
            )}
          </aside>
        )}
      </div>

      {/* Selos e links, centralizados sob o cartão. */}
      <div className="mx-auto mt-6 max-w-[982px]">
        <div className="flex flex-wrap items-start justify-center gap-8">
          <span className="chk-seal">
            <span className="chk-seal-circle"><ShieldCheck className="h-4 w-4" /></span>
            <span className="chk-seal-text">Compra<br />100% Segura</span>
          </span>
          <span className="chk-seal">
            <span className="chk-seal-circle"><Lock className="h-4 w-4" /></span>
            <span className="chk-seal-text">Privacidade<br />Protegida</span>
          </span>
          <span className="chk-seal">
            <span className="chk-seal-circle"><CreditCard className="h-4 w-4" /></span>
            <span className="chk-seal-text">Pagamento<br />via pagar.me</span>
          </span>
        </div>
        <p className="mt-5 text-center text-xs">
          <a href="/privacy" className="chk-link">Política de privacidade</a>
          <span className="mx-2" style={MUTED}>·</span>
          <a href="/terms" className="chk-link">Termos de compra</a>
        </p>
      </div>
    </div>
  );
}
