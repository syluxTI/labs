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
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  createMyCompany,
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

// "Não tem empresa?" de /selecionar-empresa (BRL-310) — para quem chega sem
// empresa formal (sem CNPJ: projeto, marca pessoal, negócio em construção).
// Cria uma empresa SIMPLIFICADA em shared.companies via create_my_company
// (mesma RPC do "Adicionar empresa"). Obrigatórios: nome da marca, segmento,
// há quanto tempo atua, faturamento mensal, ticket médio e o que vende. Site
// e redes ficam opcionais. Sem empresa primária, a nova vira
// profiles.company_id e o usuário segue o fluxo normal.

const EMPTY_FORM = {
  brandName: "",
  segment: "",
  services: "",
  website: "",
  instagram: "",
  tiktok: "",
  yearsInBusiness: "",
  monthlyRevenue: "",
  averageTicket: "",
};

export function NoCompanyDialog() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  // Segmento é um combobox com busca da lista canônica (SEGMENTS); "Outro"
  // (ou um termo sem correspondência) vira texto livre.
  const [segmentOutro, setSegmentOutro] = useState(false);

  const update = <K extends keyof typeof EMPTY_FORM>(k: K, v: string) =>
    setForm((prev) => ({ ...prev, [k]: v }));

  // Checagem de qualidade via IA do "O que você vende" — mesma função edge do
  // onboarding do Maestro (pega lixo/placeholder que passa no mínimo de tamanho).
  const servicesAi = useAiFieldValidation("maestro-validate-main-product");

  const monthlyRevenue = parseBRLInteger(form.monthlyRevenue);
  const averageTicket = parseBRLInteger(form.averageTicket);
  // "Há quanto tempo atua" aceita 0 (negócio novo) — só precisa ser um número.
  // O botão fica sempre clicável; no clique com pendências, os campos que
  // faltam ficam destacados em vermelho (mesmo padrão do cadastro de perfil).
  const [showErrors, setShowErrors] = useState(false);
  const missing = {
    brandName: form.brandName.trim().length === 0,
    segment: form.segment.trim().length === 0,
    yearsInBusiness:
      form.yearsInBusiness.trim().length === 0 ||
      parseBRLNumber(form.yearsInBusiness) === null,
    monthlyRevenue: monthlyRevenue === null || monthlyRevenue <= 0,
    averageTicket: averageTicket === null || averageTicket <= 0,
    services: form.services.trim().length === 0,
  };
  const hasMissing = Object.values(missing).some(Boolean);
  const fieldError = (k: keyof typeof missing) => showErrors && missing[k];

  const createMutation = useMutation({
    mutationFn: async () =>
      createMyCompany({
        name: form.brandName,
        segment: form.segment,
        services_description: form.services,
        website: form.website.trim() ? `https://${form.website.trim()}` : null,
        extras: {
          instagram_handle: form.instagram.trim().replace(/^@+/, "") || null,
          tiktok_handle: form.tiktok.trim().replace(/^@+/, "") || null,
          years_in_business: parseBRLNumber(form.yearsInBusiness),
          current_monthly_revenue: monthlyRevenue,
          average_ticket: averageTicket,
        },
      }),
    onSuccess: ({ extrasError }) => {
      queryClient.invalidateQueries({ queryKey: ["user-companies"] });
      queryClient.invalidateQueries({ queryKey: ["company-settings"] });
      queryClient.invalidateQueries({ queryKey: ["company"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      if (extrasError) {
        toast.warning("Marca cadastrada, mas parte dos dados opcionais não foi salva.", {
          description: "Você pode completá-los depois em Conta.",
        });
      } else {
        toast.success("Marca cadastrada! Agora é só entrar.");
      }
      setOpen(false);
      setForm(EMPTY_FORM);
      setSegmentOutro(false);
      setShowErrors(false);
      servicesAi.reset();
    },
    onError: (error: Error) => {
      const msg = error?.message ?? "";
      if (msg.includes("mesmo nome") || msg.includes("esse nome")) {
        toast.error("Você já está vinculado a uma empresa com esse nome.");
      } else {
        toast.error("Erro ao cadastrar. Tente novamente.");
      }
    },
  });

  // Gate do submit: aguarda a checagem de IA (sem desabilitar o botão durante
  // o blur — o clique se perderia) e só então cria a empresa.
  const [aiGate, setAiGate] = useState(false);
  const handleSubmit = async () => {
    if (aiGate || createMutation.isPending) return;
    if (hasMissing) {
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
        <Button size="lg" className="gap-2 bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-400/90 hover:to-yellow-500/90 text-base text-amber-950">
          <Sparkles className="h-5 w-5" />
          Não tem empresa?
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg border-amber-400/30 bg-gradient-to-b from-amber-400/10 via-transparent to-transparent">
        <DialogHeader>
          <DialogTitle>Cadastre seu empreendimento</DialogTitle>
          <DialogDescription>
            Sem CNPJ ou empresa formal? Sem problema! Cadastre seu empreendimento,
            projeto ou negócio em construção.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="no-company-brand" className={cn(fieldError("brandName") && "text-destructive")}>
              Nome da marca *
            </Label>
            <Input
              id="no-company-brand"
              value={form.brandName}
              onChange={(e) => update("brandName", e.target.value)}
              placeholder="Como seu negócio é (ou vai ser) conhecido"
              maxLength={200}
              className={cn(fieldError("brandName") && "border-destructive focus-visible:ring-destructive")}
            />
            {fieldError("brandName") && (
              <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Ainda não decidiu? Use o nome provisório — dá para mudar depois.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="no-company-segment" className={cn(fieldError("segment") && "text-destructive")}>
                Segmento *
              </Label>
              <SegmentCombobox
                id="no-company-segment"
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
              <Label htmlFor="no-company-years" className={cn(fieldError("yearsInBusiness") && "text-destructive")}>
                Há quanto tempo atua (anos) *
              </Label>
              <Input
                id="no-company-years"
                inputMode="numeric"
                value={form.yearsInBusiness}
                onChange={(e) => update("yearsInBusiness", onlyDigits(e.target.value))}
                placeholder="0"
                className={cn(fieldError("yearsInBusiness") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("yearsInBusiness") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Menos de 1 ano? Responda 1.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="no-company-revenue" className={cn(fieldError("monthlyRevenue") && "text-destructive")}>
                Faturamento mensal médio (R$) *
              </Label>
              <Input
                id="no-company-revenue"
                inputMode="decimal"
                value={form.monthlyRevenue}
                onChange={(e) => update("monthlyRevenue", formatBRLInput(e.target.value))}
                placeholder="15.000,00"
                className={cn(fieldError("monthlyRevenue") && "border-destructive focus-visible:ring-destructive")}
              />
              {fieldError("monthlyRevenue") && (
                <p className="text-sm font-medium text-destructive">Campo obrigatório.</p>
              )}
              <p className="text-xs text-muted-foreground">
                Não precisa ser exato — se não souber, coloque uma estimativa.
                Ainda não vende? Coloque quanto espera faturar por mês.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="no-company-ticket" className={cn(fieldError("averageTicket") && "text-destructive")}>
                Ticket médio (R$) *
              </Label>
              <Input
                id="no-company-ticket"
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
              <Label htmlFor="no-company-website">Site (se tiver)</Label>
              <PrefixedInput
                prefix="https://"
                id="no-company-website"
                value={form.website}
                onChange={(e) => update("website", stripUrlPrefix(e.target.value))}
                placeholder="suamarca.com.br"
                maxLength={390}
              />
              <p className="text-xs text-muted-foreground">
                Se ainda não tiver, deixe em branco.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="no-company-instagram">Instagram da marca</Label>
              <PrefixedInput
                prefix="@"
                id="no-company-instagram"
                value={form.instagram}
                onChange={(e) => update("instagram", stripHandlePrefix(e.target.value))}
                placeholder="suamarca"
                maxLength={120}
              />
              <p className="text-xs text-muted-foreground">
                O @ do perfil. Se ainda não tiver, deixe em branco.
              </p>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="no-company-tiktok">TikTok da marca</Label>
              <PrefixedInput
                prefix="@"
                id="no-company-tiktok"
                value={form.tiktok}
                onChange={(e) => update("tiktok", stripHandlePrefix(e.target.value))}
                placeholder="suamarca"
                maxLength={120}
              />
              <p className="text-xs text-muted-foreground">
                O @ do perfil. Se ainda não tiver, deixe em branco.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="no-company-services" className={cn(fieldError("services") && "text-destructive")}>
              O que você vende ou pretende vender? *
            </Label>
            <Textarea
              id="no-company-services"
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
              Pode ser o que pretende oferecer, mesmo que ainda seja só uma ideia.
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
              <Sparkles className="h-4 w-4" />
            )}
            Cadastrar marca
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
