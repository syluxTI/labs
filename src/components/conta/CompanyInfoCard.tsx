import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Building2, Loader2, Save } from "lucide-react";

export interface CompanySettingsData {
  id: string;
  name: string | null;
  trading_name: string | null;
  cnpj: string | null;
  segment: string | null;
  number_employees: string | null;
  website: string | null;
  instagram_handle: string | null;
  linkedin_handle: string | null;
  tiktok_handle: string | null;
  current_monthly_revenue: number | null;
  projected_annual_revenue: number | null;
  average_ticket: number | null;
  services_description: string | null;
}

export interface CompanyUpdates {
  name: string;
  trading_name: string | null;
  segment: string | null;
  number_employees: string | null;
  website: string | null;
  instagram_handle: string | null;
  linkedin_handle: string | null;
  tiktok_handle: string | null;
  current_monthly_revenue: number | null;
  projected_annual_revenue: number | null;
  average_ticket: number | null;
  services_description: string | null;
}

interface CompanyInfoCardProps {
  company: CompanySettingsData;
  /** Dono = profiles.company_id aponta para esta empresa. Sócio vê read-only. */
  isOwner: boolean;
  onSave: (updates: CompanyUpdates) => void;
  saving?: boolean;
}

const formatBRL = (value: number | null) =>
  value != null ? `R$ ${Number(value).toLocaleString("pt-BR")}` : "";

// Campos monetários são editados como número puro e persistidos como numeric;
// string vazia vira null (campo não preenchido, não zero).
const parseMoney = (value: string): number | null => {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isNaN(parsed) ? null : parsed;
};

const emptyToNull = (value: string): string | null => {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

export function CompanyInfoCard({ company, isOwner, onSave, saving = false }: CompanyInfoCardProps) {
  const [name, setName] = useState("");
  const [tradingName, setTradingName] = useState("");
  const [segment, setSegment] = useState("");
  const [numberEmployees, setNumberEmployees] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");
  const [linkedin, setLinkedin] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [monthlyRevenue, setMonthlyRevenue] = useState("");
  const [annualRevenue, setAnnualRevenue] = useState("");
  const [averageTicket, setAverageTicket] = useState("");
  const [servicesDescription, setServicesDescription] = useState("");

  useEffect(() => {
    setName(company.name || "");
    setTradingName(company.trading_name || "");
    setSegment(company.segment || "");
    setNumberEmployees(company.number_employees || "");
    setWebsite(company.website || "");
    setInstagram(company.instagram_handle || "");
    setLinkedin(company.linkedin_handle || "");
    setTiktok(company.tiktok_handle || "");
    setMonthlyRevenue(company.current_monthly_revenue != null ? String(company.current_monthly_revenue) : "");
    setAnnualRevenue(company.projected_annual_revenue != null ? String(company.projected_annual_revenue) : "");
    setAverageTicket(company.average_ticket != null ? String(company.average_ticket) : "");
    setServicesDescription(company.services_description || "");
  }, [company]);

  const handleSave = () => {
    onSave({
      name: name.trim() || company.name || "",
      trading_name: emptyToNull(tradingName),
      segment: emptyToNull(segment),
      number_employees: emptyToNull(numberEmployees),
      website: emptyToNull(website),
      instagram_handle: emptyToNull(instagram),
      linkedin_handle: emptyToNull(linkedin),
      tiktok_handle: emptyToNull(tiktok),
      current_monthly_revenue: parseMoney(monthlyRevenue),
      projected_annual_revenue: parseMoney(annualRevenue),
      average_ticket: parseMoney(averageTicket),
      services_description: emptyToNull(servicesDescription),
    });
  };

  const readOnly = !isOwner;

  return (
    <Card className={readOnly ? "opacity-75" : undefined}>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Building2 className="w-4 h-4" />
          Dados da Empresa
        </CardTitle>
        <CardDescription>
          {readOnly
            ? "Somente o dono da empresa pode alterar estes dados"
            : "Você é o responsável por esta empresa — mantenha os dados atualizados"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="company-name">Razão Social</Label>
            <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} disabled={readOnly} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-trading-name">Nome Fantasia</Label>
            <Input id="company-trading-name" value={tradingName} onChange={(e) => setTradingName(e.target.value)} disabled={readOnly} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>CNPJ</Label>
            {/* CNPJ é identidade fiscal — alteração só via consultor/staff. */}
            <Input value={company.cnpj || ""} disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-segment">Segmento</Label>
            <Input id="company-segment" value={segment} onChange={(e) => setSegment(e.target.value)} disabled={readOnly} />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="company-employees">Nº de Colaboradores</Label>
          <Input id="company-employees" value={numberEmployees} onChange={(e) => setNumberEmployees(e.target.value)} disabled={readOnly} />
        </div>
        <Separator />
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="company-website">Site</Label>
            <Input id="company-website" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" disabled={readOnly} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-instagram">Instagram</Label>
            <Input id="company-instagram" value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@suaempresa" disabled={readOnly} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="company-linkedin">LinkedIn</Label>
            <Input id="company-linkedin" value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="https://linkedin.com/company/suaempresa" disabled={readOnly} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-tiktok">TikTok</Label>
            <Input id="company-tiktok" value={tiktok} onChange={(e) => setTiktok(e.target.value)} placeholder="@suaempresa" disabled={readOnly} />
          </div>
        </div>
        <Separator />
        <div className="grid grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="company-monthly-revenue">Faturamento Mensal</Label>
            {readOnly ? (
              <Input value={formatBRL(company.current_monthly_revenue)} disabled />
            ) : (
              <Input id="company-monthly-revenue" type="number" min="0" step="0.01" value={monthlyRevenue} onChange={(e) => setMonthlyRevenue(e.target.value)} placeholder="R$" />
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-annual-revenue">Receita Anual</Label>
            {readOnly ? (
              <Input value={formatBRL(company.projected_annual_revenue)} disabled />
            ) : (
              <Input id="company-annual-revenue" type="number" min="0" step="0.01" value={annualRevenue} onChange={(e) => setAnnualRevenue(e.target.value)} placeholder="R$" />
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="company-average-ticket">Ticket Médio</Label>
            {readOnly ? (
              <Input value={formatBRL(company.average_ticket)} disabled />
            ) : (
              <Input id="company-average-ticket" type="number" min="0" step="0.01" value={averageTicket} onChange={(e) => setAverageTicket(e.target.value)} placeholder="R$" />
            )}
          </div>
        </div>
        {(isOwner || company.services_description) && (
          <div className="space-y-2">
            <Label htmlFor="company-services">Descrição dos Serviços</Label>
            <Textarea
              id="company-services"
              value={servicesDescription}
              onChange={(e) => setServicesDescription(e.target.value)}
              disabled={readOnly}
              rows={3}
            />
          </div>
        )}
        {isOwner && (
          <div className="flex justify-end">
            <Button onClick={handleSave} disabled={saving} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Salvar Empresa
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
