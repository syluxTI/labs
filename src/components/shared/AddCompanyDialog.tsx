import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  createMyCompany,
  formatCNPJ,
  parseBRLNumber,
  parseBRLInteger,
  onlyDigits,
  formatBRLInput,
} from "@/lib/createMyCompany";
import { SegmentCombobox } from "@/components/shared/SegmentCombobox";
import { PrefixedInput, stripHandlePrefix, stripUrlPrefix } from "@/components/shared/PrefixedInput";
import { useAiFieldValidation } from "@/hooks/useAiFieldValidation";
import { AiValidationHint } from "@/components/shared/AiValidationHint";
import { cn } from "@/lib/utils";

// Botão "Adicionar empresa" — vivia em /conta (BRL-223 Fase 2b) e mudou para
// /selecionar-empresa (BRL-310): a criação de empresa acontece na seleção,
// junto do fluxo de primeiro acesso. Para quem TEM empresa constituída.
// Obrigatórios: nome, CNPJ, segmento, nº de colaboradores, sócios,
// faturamento mensal, ticket médio e o que vende; o resto de
// shared.companies fica opcional. Quem não tem empresa usa o
// "Não tem empresa?" (NoCompanyDialog).
//
// Criação via RPC create_my_company (INSERT em shared.companies é staff-only
// por RLS; a RPC também valida CNPJ duplicado) + UPDATE dos campos ricos.
// Sem empresa primária a nova vira profiles.company_id; com primária ela é
// associada por pertença em shared.company_products.

const EMPTY_FORM = {
  name: "",
  cnpj: "",
  tradingName: "",
  segment: "",
  yearsInBusiness: "",
  numberEmployees: "",
  businessUnits: "",
  hasPartners: "" as "" | "sim" | "nao",
  monthlyRevenue: "",
  projectedAnnualRevenue: "",
  averageTicket: "",
  services: "",
  website: "",
  instagram: "",
  linkedin: "",
  tiktok: "",
};

export function AddCompanyDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  // Segmento é um combobox com busca da lista canônica (SEGMENTS); "Outro"
  // (ou um termo sem correspondência) vira texto livre.
  const [segmentOutro, setSegmentOutro] = useState(false);

  const update = <K extends keyof typeof EMPTY_FORM>(k: K, v: (typeof EMPTY_FORM)[K]) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  // Checagem de qualidade via IA do "O que a empresa vende/faz" — mesma função
  // edge do onboarding do Maestro (pega lixo/placeholder que passa no mínimo de tamanho).
  const servicesAi = useAiFieldValidation("maestro-validate-main-product");

  const cnpjDigits = form.cnpj.replace(/\D/g, "");
  const monthlyRevenue = parseBRLInteger(form.monthlyRevenue);
  const averageTicket = parseBRLInteger(form.averageTicket);
  const projectedAnnualRevenue = parseBRLInteger(form.projectedAnnualRevenue);
  // Receita anual projetada é opcional, mas se preenchida precisa ser pelo
  // menos 12x o faturamento mensal médio (projetar crescer menos que manter
  // o faturamento atual é erro de digitação certo).
  const projectedTooLow =
    projectedAnnualRevenue !== null &&
    monthlyRevenue !== null &&
    projectedAnnualRevenue < monthlyRevenue * 12;
  // O botão fica sempre clicável; no clique com pendências, os campos que
  // faltam ficam destacados em vermelho (mesmo padrão do cadastro de perfil).
  const [showErrors, setShowErrors] = useState(false);
  const missing = {
    name: form.name.trim().length < 2,
    cnpj: cnpjDigits.length !== 14,
    segment: form.segment.trim().length === 0,
    numberEmployees: form.numberEmployees.trim().length === 0,
    hasPartners: form.hasPartners === "",
    monthlyRevenue: monthlyRevenue === null || monthlyRevenue <= 0,
    averageTicket: averageTicket === null || averageTicket <= 0,
    services: form.services.trim().length === 0,
  };
  const hasMissing = Object.values(missing).some(Boolean);
  const fieldError = (k: keyof typeof missing) => showErrors && missing[k];

  const createMutation = useMutation({
    mutationFn: async () =>
      createMyCompany({
        name: form.name,
        cnpj: cnpjDigits,
        segment: form.segment,
        services_description: form.services,
        website: form.website.trim() ? `https://${form.website.trim()}` : null,
        extras: {
          trading_name: form.tradingName.trim() || null,
          years_in_business: parseBRLNumber(form.yearsInBusiness),
          number_employees: form.numberEmployees.trim() || null,
          business_units: parseBRLNumber(form.businessUnits),
          has_partners:
            form.hasPartners === "sim" ? true : form.hasPartners === "nao" ? false : null,
          current_monthly_revenue: parseBRLInteger(form.monthlyRevenue),
          projected_annual_revenue: parseBRLInteger(form.projectedAnnualRevenue),
          average_ticket: parseBRLInteger(form.averageTicket),
          instagram_handle: form.instagram.trim().replace(/^@+/, "") || null,
          linkedin_handle: form.linkedin.trim() ? `https://${form.linkedin.trim()}` : null,
          tiktok_handle: form.tiktok.trim().replace(/^@+/, "") || null,
        },
      }),
    onSuccess: ({ extrasError }) => {
      queryClient.invalidateQueries({ queryKey: ["user-companies"] });
      queryClient.invalidateQueries({ queryKey: ["company-settings"] });
      queryClient.invalidateQueries({ queryKey: ["company"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      if (extrasError) {
        toast.warning("Empresa adicionada, mas parte dos dados opcionais não foi salva.", {
          description: "Você pode completá-los depois em Conta.",
        });
      } else {
        toast.success("Empresa adicionada!");
      }
      setOpen(false);
      setForm(EMPTY_FORM);
      setSegmentOutro(false);
      setShowErrors(false);
      servicesAi.reset();
    },
    onError: (error: Error) => {
      const msg = error?.message ?? "";
      if (msg.includes("CNPJ já possui cadastro")) {
        toast.error("Este CNPJ já possui cadastro na plataforma. Se a empresa é sua, fale com o suporte.");
      } else if (msg.includes("CNPJ inválido")) {
        toast.error("CNPJ inválido — confira os 14 dígitos.");
      } else if (msg.includes("mesmo nome") || msg.includes("esse nome")) {
        toast.error("Você já está vinculado a uma empresa com esse nome.");
      } else if (msg.includes("produto ativo")) {
        toast.error("Você precisa de ao menos um produto ativo para vincular uma nova empresa.");
      } else {
        toast.error("Erro ao adicionar a empresa. Tente novamente.");
      }
    },
  });

  // Gate do submit: aguarda a checagem de IA (sem desabilitar o botão durante
  // o blur — o clique se perderia) e só então cria a empresa.
  const [aiGate, setAiGate] = useState(false);
  const handleSubmit = async () => {
    if (aiGate || createMutation.isPending) return;
    // projectedTooLow já tem mensagem inline própria abaixo do campo.
    if (hasMissing || projectedTooLow) {
      setShowErrors(true);
      return;
    }
    setShowErrors(false);
    setAiGate(true);
    try {
      const check = await servicesAi.ensureValid(form.services);
      if (!check.valid) return;
      createMutation.mutate();
    } finally {
      setAiGate(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setShowErrors(false);
          servicesAi.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button size="lg" className="gap-2 bg-gradient-to-r from-primary to-orange-600 hover:from-primary/90 hover:to-orange-600/90 text-base text-primary-foreground">
          <Plus className="h-5 w-5" />
          Adicionar empresa
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl border-primary/20 bg-gradient-to-b from-primary/10 via-transparent to-transparent">
        <DialogHeader>
          <DialogTitle>Adicionar empresa</DialogTitle>
          <DialogDescription>
            A nova empresa fica vinculada à sua conta e aparece na seleção de
            empresas. Os campos marcados com * são obrigatórios, o resto você
            pode completar depois.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="add-company-name" className={cn(fieldError("name") && "text-destructive")}>
                Nome da empresa *
              </Label>
              <Input
                id="add-company-name"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="Razão social"
                maxLength={200}
                className={cn(fieldError("name") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("name") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                A razão social que consta no CNPJ.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-cnpj" className={cn(fieldError("cnpj") && "text-destructive")}>
                CNPJ *
              </Label>
              <Input
                id="add-company-cnpj"
                value={form.cnpj}
                onChange={(e) => update("cnpj", formatCNPJ(e.target.value))}
                placeholder="00.000.000/0000-00"
                className={cn(fieldError("cnpj") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("cnpj") && (
                <p className="text-sm font-medium text-destructive">
                  {cnpjDigits.length > 0
                    ? "CNPJ incompleto — confira os 14 dígitos."
                    : "Campo obrigatório."}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Os 14 dígitos, como no cartão CNPJ.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-trading">Nome fantasia</Label>
              <Input
                id="add-company-trading"
                value={form.tradingName}
                onChange={(e) => update("tradingName", e.target.value)}
                placeholder="Como a empresa é conhecida"
                maxLength={200}
              />
              <p className="text-xs text-muted-foreground">
                Se for igual à razão social, pode deixar em branco.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-segment" className={cn(fieldError("segment") && "text-destructive")}>
                Segmento *
              </Label>
              <SegmentCombobox
                id="add-company-segment"
                value={form.segment}
                usingOutro={segmentOutro}
                onChange={(v, outro) => {
                  setSegmentOutro(outro);
                  update("segment", v);
                }}
              />
              {fieldError("segment") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Escolha o mais próximo do seu negócio.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-years">Anos de mercado</Label>
              <Input
                id="add-company-years"
                inputMode="numeric"
                value={form.yearsInBusiness}
                onChange={(e) => update("yearsInBusiness", onlyDigits(e.target.value))}
                placeholder="5"
              />
              <p className="text-xs text-muted-foreground">
                Menos de 1 ano de mercado? Responda 1.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-employees" className={cn(fieldError("numberEmployees") && "text-destructive")}>
                Nº de colaboradores *
              </Label>
              <Input
                id="add-company-employees"
                inputMode="numeric"
                value={form.numberEmployees}
                onChange={(e) => update("numberEmployees", onlyDigits(e.target.value))}
                placeholder="12"
                className={cn(fieldError("numberEmployees") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("numberEmployees") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Todos que trabalham no negócio hoje, incluindo você.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-units">Nº de unidades de negócio</Label>
              <Input
                id="add-company-units"
                inputMode="numeric"
                value={form.businessUnits}
                onChange={(e) => update("businessUnits", onlyDigits(e.target.value))}
                placeholder="1"
              />
              <p className="text-xs text-muted-foreground">
                Filiais, lojas ou frentes de atuação. Na dúvida, responda 1.
              </p>
            </div>
            <div className="space-y-2">
              <Label className={cn(fieldError("hasPartners") && "text-destructive")}>Possui sócios? *</Label>
              <div className="flex gap-2">
                {(["sim", "nao"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={form.hasPartners === v}
                    onClick={() => update("hasPartners", form.hasPartners === v ? "" : v)}
                    className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-colors ${
                      form.hasPartners === v
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-primary/50"
                    }`}
                  >
                    {v === "sim" ? "Sim" : "Não"}
                  </button>
                ))}
              </div>
              {fieldError("hasPartners") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Alguém além de você tem participação na empresa?
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-revenue" className={cn(fieldError("monthlyRevenue") && "text-destructive")}>
                Faturamento mensal médio (R$) *
              </Label>
              <Input
                id="add-company-revenue"
                inputMode="decimal"
                value={form.monthlyRevenue}
                onChange={(e) => update("monthlyRevenue", formatBRLInput(e.target.value))}
                placeholder="150.000,00"
                className={cn(fieldError("monthlyRevenue") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("monthlyRevenue") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Não precisa ser exato — se não souber, coloque uma estimativa.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-projected">Receita anual projetada (R$)</Label>
              <Input
                id="add-company-projected"
                inputMode="decimal"
                value={form.projectedAnnualRevenue}
                onChange={(e) => update("projectedAnnualRevenue", formatBRLInput(e.target.value))}
                placeholder="2.000.000,00"
                aria-invalid={projectedTooLow}
              />
              <p className="text-xs text-muted-foreground">
                Qualquer estimativa maior que 12 vezes o faturamento mensal médio serve.
              </p>
              {projectedTooLow && (
                <p className="text-sm font-medium text-destructive leading-snug">
                  A receita anual projetada deve ser pelo menos 12x o
                  faturamento mensal médio (mínimo de R${" "}
                  {(monthlyRevenue * 12).toLocaleString("pt-BR")}).
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-ticket" className={cn(fieldError("averageTicket") && "text-destructive")}>
                Ticket médio (R$) *
              </Label>
              <Input
                id="add-company-ticket"
                inputMode="decimal"
                value={form.averageTicket}
                onChange={(e) => update("averageTicket", formatBRLInput(e.target.value))}
                placeholder="500,00"
                className={cn(fieldError("averageTicket") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("averageTicket") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Valor médio de uma venda. Se não souber, estime.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-website">Site</Label>
              <PrefixedInput
                prefix="https://"
                id="add-company-website"
                value={form.website}
                onChange={(e) => update("website", stripUrlPrefix(e.target.value))}
                placeholder="suaempresa.com.br"
                maxLength={390}
              />
              <p className="text-xs text-muted-foreground">
                Se não tiver, deixe em branco.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-instagram">Instagram da empresa</Label>
              <PrefixedInput
                prefix="@"
                id="add-company-instagram"
                value={form.instagram}
                onChange={(e) => update("instagram", stripHandlePrefix(e.target.value))}
                placeholder="suaempresa"
                maxLength={120}
              />
              <p className="text-xs text-muted-foreground">
                O @ do perfil da empresa. Se não tiver, deixe em branco.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-linkedin">LinkedIn da empresa</Label>
              <PrefixedInput
                prefix="https://"
                id="add-company-linkedin"
                value={form.linkedin}
                onChange={(e) => update("linkedin", stripUrlPrefix(e.target.value))}
                placeholder="linkedin.com/company/suaempresa"
                maxLength={290}
              />
              <p className="text-xs text-muted-foreground">
                O endereço da página da empresa. Se não tiver, deixe em branco.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-company-tiktok">TikTok da empresa</Label>
              <PrefixedInput
                prefix="@"
                id="add-company-tiktok"
                value={form.tiktok}
                onChange={(e) => update("tiktok", stripHandlePrefix(e.target.value))}
                placeholder="suaempresa"
                maxLength={120}
              />
              <p className="text-xs text-muted-foreground">
                O @ do perfil da empresa. Se não tiver, deixe em branco.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="add-company-services" className={cn(fieldError("services") && "text-destructive")}>
              O que a empresa vende/faz *
            </Label>
            <Textarea
              id="add-company-services"
              value={form.services}
              onChange={(e) => update("services", e.target.value)}
              onBlur={(e) => servicesAi.validate(e.target.value)}
              placeholder="Descrição curta dos produtos ou serviços"
              rows={3}
              maxLength={4000}
              className={cn(fieldError("services") && "border-destructive focus-visible:ring-destructive")}
            />
            {fieldError("services") && (
              <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Uma ou duas frases sobre os principais produtos ou serviços já resolvem.
            </p>
            <AiValidationHint validation={servicesAi.validation} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={createMutation.isPending || aiGate}
            className="gap-2"
          >
            {createMutation.isPending || aiGate ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
