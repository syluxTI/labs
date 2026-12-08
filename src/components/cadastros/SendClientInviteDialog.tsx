import { useMemo, useState } from "react";
import { Building2, Check, ChevronsUpDown, Loader2, Send, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { SkeletonRows } from "@/components/shared/Skeletons";
import { cn } from "@/lib/utils";
import {
  MAESTRO_PLAN_OPTIONS,
  PRODUCTS,
  type MaestroPlan,
  type ProductSlug,
} from "./products";
import { useSendClientInvite } from "@/hooks/useClientInvites";
import { useCompaniesList } from "@/hooks/useCompaniesList";
import { useConviteWhatsAppSettings } from "@/hooks/useConviteWhatsApp";
import { formatBrPhoneInput } from "@/lib/br-phone";

type CompanyMode = "existing" | "new";

// Popup do CS pra convidar um cliente: e-mail + nome + EMPRESA (uma existente
// ou uma nova) + quais produtos ele vai ter. Dispara o email de cadastro e
// libera os produtos marcados na empresa já no envio; o cliente entra nela no
// cadastro (ou na hora, se o e-mail já tem conta). A empresa é obrigatória:
// convite sem empresa deixava o cliente entrando com tudo de cadeado.
export function SendClientInviteDialog() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [companyMode, setCompanyMode] = useState<CompanyMode>("existing");
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState("");
  // Enquanto o CS não mexe no nome da empresa nova, ele acompanha o nome do
  // cliente (empresa com o nome da pessoa é o caso comum da Academia).
  const [newCompanyTouched, setNewCompanyTouched] = useState(false);
  const [selected, setSelected] = useState<Set<ProductSlug>>(new Set());
  const [maestroPlan, setMaestroPlan] = useState<MaestroPlan>("pro");
  const send = useSendClientInvite();
  const { data: companies = [], isLoading: companiesLoading } = useCompaniesList();
  const { data: whatsappConfig } = useConviteWhatsAppSettings(open);
  const whatsappAtivo = !!whatsappConfig?.enabled && !!whatsappConfig?.instance_id;

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === companyId) ?? null,
    [companies, companyId],
  );

  const reset = () => {
    setEmail("");
    setName("");
    setWhatsapp("");
    setCompanyMode("existing");
    setCompanyId(null);
    setCompanyOpen(false);
    setNewCompanyName("");
    setNewCompanyTouched(false);
    setSelected(new Set());
    setMaestroPlan("pro");
  };

  const toggle = (slug: ProductSlug, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(slug);
      else next.delete(slug);
      return next;
    });
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!newCompanyTouched) setNewCompanyName(value);
  };

  const companyOk =
    companyMode === "existing" ? !!companyId : newCompanyName.trim().length > 0;
  const whatsappDigits = whatsapp.replace(/\D/g, "");
  const whatsappOk = whatsappDigits.length === 0 || whatsappDigits.length >= 10;
  const canSubmit =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
    companyOk &&
    whatsappOk &&
    selected.size > 0;

  const handleSubmit = () => {
    if (!canSubmit) return;
    send.mutate(
      {
        email: email.trim(),
        full_name: name.trim() || null,
        whatsapp: whatsappDigits.length >= 10 ? whatsapp.trim() : null,
        products: Array.from(selected),
        maestro_plan: selected.has("maestro") ? maestroPlan : null,
        company_id: companyMode === "existing" ? companyId : null,
        new_company_name: companyMode === "new" ? newCompanyName.trim() : null,
      },
      {
        onSuccess: () => {
          reset();
          setOpen(false);
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <Button className="gap-2" onClick={() => setOpen(true)}>
        <UserPlus className="w-4 h-4" />
        Enviar convite
      </Button>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convidar cliente</DialogTitle>
          <DialogDescription>
            Envie um convite de cadastro. Os produtos marcados são liberados na
            empresa agora, e o cliente entra nela ao se cadastrar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="invite-email">E-mail do cliente *</Label>
            <Input
              id="invite-email"
              type="email"
              placeholder="cliente@empresa.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="invite-name">Nome (opcional)</Label>
            <Input
              id="invite-name"
              placeholder="Nome do contato"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="invite-whatsapp">WhatsApp (opcional)</Label>
            <Input
              id="invite-whatsapp"
              placeholder="(61) 99999-0000"
              inputMode="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(formatBrPhoneInput(e.target.value))}
              aria-invalid={!whatsappOk}
            />
            {!whatsappOk ? (
              <p className="text-xs text-destructive">
                Informe DDD + número (10 ou 11 dígitos).
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {whatsappAtivo
                  ? "O convite também vai por WhatsApp, com o mesmo link de cadastro."
                  : "O envio por WhatsApp está desligado em Hub › Configurações; por ora o convite vai só por e-mail."}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label>Empresa do cliente *</Label>
            <RadioGroup
              value={companyMode}
              onValueChange={(v) => setCompanyMode(v as CompanyMode)}
              className="grid grid-cols-2 gap-3"
            >
              <Label
                htmlFor="invite-company-existing"
                className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 hover:bg-muted/50"
              >
                <RadioGroupItem value="existing" id="invite-company-existing" />
                <span className="text-sm font-medium">Empresa existente</span>
              </Label>
              <Label
                htmlFor="invite-company-new"
                className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 hover:bg-muted/50"
              >
                <RadioGroupItem value="new" id="invite-company-new" />
                <span className="text-sm font-medium">Criar empresa</span>
              </Label>
            </RadioGroup>

            {companyMode === "existing" ? (
              <Popover open={companyOpen} onOpenChange={setCompanyOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    aria-expanded={companyOpen}
                    className="w-full justify-between font-normal"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Building2 className="h-4 w-4 shrink-0 opacity-50" />
                      <span className="truncate">
                        {selectedCompany
                          ? selectedCompany.trading_name || selectedCompany.name
                          : "Buscar empresa..."}
                      </span>
                    </span>
                    <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-[--radix-popover-trigger-width]">
                  <Command>
                    <CommandInput placeholder="Nome, nome fantasia ou CNPJ..." />
                    <CommandList>
                      {companiesLoading ? (
                        <SkeletonRows rows={4} className="p-2" label="Carregando empresas" />
                      ) : (
                        <>
                          <CommandEmpty>
                            Nenhuma empresa encontrada. Use "Criar empresa".
                          </CommandEmpty>
                          <CommandGroup>
                            {companies.map((c) => (
                              <CommandItem
                                key={c.id}
                                value={`${c.name} ${c.trading_name ?? ""} ${c.cnpj ?? ""}`}
                                onSelect={() => {
                                  setCompanyId(c.id);
                                  setCompanyOpen(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "h-4 w-4 mr-2",
                                    companyId === c.id ? "opacity-100" : "opacity-0",
                                  )}
                                />
                                <div className="flex min-w-0 flex-col">
                                  <span className="truncate">{c.trading_name || c.name}</span>
                                  {(c.trading_name || c.cnpj) && (
                                    <span className="truncate text-xs text-muted-foreground">
                                      {[c.trading_name ? c.name : null, c.cnpj]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  )}
                                </div>
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </>
                      )}
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            ) : (
              <div className="space-y-1">
                <Input
                  id="invite-company-name"
                  placeholder="Nome da empresa"
                  value={newCompanyName}
                  onChange={(e) => {
                    setNewCompanyTouched(true);
                    setNewCompanyName(e.target.value);
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Sem empresa formal? Use o nome do cliente. Os outros dados
                  podem ser preenchidos depois, em Cadastros.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Produtos que o cliente vai ter *</Label>
            <div className="grid grid-cols-2 gap-3">
              {PRODUCTS.map((p) => (
                <label
                  key={p.slug}
                  className="flex items-center gap-2 rounded-lg border p-3 cursor-pointer hover:bg-muted/50"
                >
                  <Checkbox
                    checked={selected.has(p.slug)}
                    onCheckedChange={(c) => toggle(p.slug, c === true)}
                  />
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: p.accent }}
                  />
                  <span className="text-sm font-medium">{p.label}</span>
                </label>
              ))}
            </div>
          </div>

          {selected.has("maestro") && (
            <div className="space-y-2">
              <Label>Plano do Maestro</Label>
              <RadioGroup
                value={maestroPlan}
                onValueChange={(v) => setMaestroPlan(v as MaestroPlan)}
                className="grid grid-cols-2 gap-3"
              >
                {MAESTRO_PLAN_OPTIONS.map((opt) => (
                  <Label
                    key={opt.code}
                    htmlFor={`invite-maestro-plan-${opt.code}`}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted/50"
                  >
                    <RadioGroupItem value={opt.code} id={`invite-maestro-plan-${opt.code}`} />
                    <div className="flex-1">
                      <p className="text-sm font-medium">{opt.name}</p>
                      <p className="text-xs font-normal text-muted-foreground">{opt.description}</p>
                    </div>
                  </Label>
                ))}
              </RadioGroup>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={send.isPending}
          >
            Cancelar
          </Button>
          <Button
            className="gap-2"
            onClick={handleSubmit}
            disabled={!canSubmit || send.isPending}
          >
            {send.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Enviar convite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
