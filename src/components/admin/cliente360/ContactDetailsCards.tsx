import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { User, Building2, GraduationCap, ExternalLink, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  customFieldsByCard,
  formatValue,
  buildUrlHref,
  type FieldFormat,
  type CustomField,
} from "@/lib/contact-cards";

// Os 3 cards de detalhe do contato (mirror BRL Mail). Read-only nessa
// versão: ediç̃ao virá em PR separado, dado que a merge inicial dos dados
// (~220 contatos das listas Vanguard + Iron Business) acabou de rodar e
// o usuário quer validar visualmente primeiro.

interface ContactLike {
  id: string;
  name: string;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  custom_fields?: Record<string, unknown> | null;
}

interface CompanyLike {
  name?: string | null;
  trading_name?: string | null;
  number_employees?: string | null;
  current_monthly_revenue?: number | null;
}

interface Props {
  contact: ContactLike;
  company?: CompanyLike | null;
}

export function ContactDetailsCards({ contact, company }: Props) {
  const custom = (contact.custom_fields as Record<string, unknown> | null) ?? {};
  const buckets = customFieldsByCard(custom);

  return (
    <div className="space-y-4">
      {/* Card 1 — Detalhes Pessoais */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <User className="w-4 h-4 text-muted-foreground" />
            Detalhes Pessoais
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Row label="Nome" value={contact.name} format="text" />
          <Row label="Sobrenome" value={contact.last_name} format="text" />
          <Row label="Email" value={contact.email} format="email" readOnly />
          <Row label="Telefone" value={contact.phone} format="phone" />
          {buckets.personal.length > 0 && <Divider />}
          {buckets.personal.map((f) => (
            <CustomRow key={f.key} field={f} />
          ))}
        </CardContent>
      </Card>

      {/* Card 2 — Detalhes da Empresa */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Building2 className="w-4 h-4 text-muted-foreground" />
            Detalhes da Empresa
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          <Row
            label="Empresa"
            value={company?.trading_name || company?.name}
            format="text"
          />
          <Row
            label="Faturamento"
            value={
              company?.current_monthly_revenue != null
                ? String(company.current_monthly_revenue)
                : null
            }
            format="currency"
          />
          <Row label="Funcionários" value={company?.number_employees} format="text" />
          {buckets.company.length > 0 && <Divider />}
          {buckets.company.map((f) => (
            <CustomRow key={f.key} field={f} />
          ))}
        </CardContent>
      </Card>

      {/* Card 3 — Detalhes do Programa */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <GraduationCap className="w-4 h-4 text-muted-foreground" />
            Detalhes do Programa
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5">
          {buckets.program.length === 0 ? (
            <p className="text-xs text-muted-foreground italic leading-relaxed">
              Sem dados de programa para este contato. Importe colunas com nomes
              como <span className="font-mono">curso</span>,{" "}
              <span className="font-mono">turma</span>,{" "}
              <span className="font-mono">mentoria</span>,{" "}
              <span className="font-mono">salus</span>,{" "}
              <span className="font-mono">vanguard</span>,{" "}
              <span className="font-mono">focus</span>.
            </p>
          ) : (
            buckets.program.map((f) => <CustomRow key={f.key} field={f} />)
          )}
        </CardContent>
      </Card>
    </div>
  );
}

interface RowProps {
  label: string;
  value: string | number | null | undefined;
  format: FieldFormat;
  readOnly?: boolean;
}

function Row({ label, value, format, readOnly }: RowProps) {
  const stringValue = value == null ? "" : String(value);
  if (stringValue === "") {
    return (
      <div className="flex justify-between items-baseline gap-2 py-0.5">
        <span className="text-[11px] text-muted-foreground shrink-0">{label}</span>
        <span className="text-xs italic text-muted-foreground/50">—</span>
      </div>
    );
  }
  return <RowFilled label={label} value={stringValue} format={format} readOnly={readOnly} />;
}

function CustomRow({ field }: { field: CustomField }) {
  return (
    <RowFilled label={field.label} value={field.value} format={field.format} />
  );
}

function RowFilled({
  label,
  value,
  format,
  readOnly,
}: {
  label: string;
  value: string;
  format: FieldFormat;
  readOnly?: boolean;
}) {
  const formatted = formatValue(value, format);

  // long_text quebra em 2 linhas (label em cima, valor abaixo)
  if (format === "long_text") {
    return (
      <div className="py-1 space-y-0.5">
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <p className="text-xs whitespace-pre-wrap text-foreground/90 leading-relaxed">
          {value}
        </p>
      </div>
    );
  }

  let valueNode: React.ReactNode = formatted;
  if (format === "url" && formatted) {
    const href = buildUrlHref(formatted);
    valueNode = (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-[#93000E] hover:underline inline-flex items-center gap-1"
      >
        <span className="truncate max-w-[160px]">{formatted}</span>
        <ExternalLink className="w-3 h-3 shrink-0" />
      </a>
    );
  } else if (format === "email" && formatted) {
    valueNode = (
      <a
        href={`mailto:${formatted}`}
        className="text-[#93000E] hover:underline truncate max-w-[200px] inline-block"
        title={formatted}
      >
        {formatted}
      </a>
    );
  } else if (format === "phone" && formatted) {
    const digits = value.replace(/\D/g, "");
    valueNode = (
      <a href={`tel:${digits}`} className="text-[#93000E] hover:underline">
        {formatted}
      </a>
    );
  }

  return (
    <div className="flex justify-between items-baseline gap-2 py-0.5">
      <span
        className={cn(
          "text-[11px] text-muted-foreground shrink-0 inline-flex items-center gap-1",
        )}
      >
        {label}
        {readOnly && <Lock className="w-2.5 h-2.5 opacity-60" />}
      </span>
      <span className="text-xs font-medium text-right min-w-0">{valueNode}</span>
    </div>
  );
}

function Divider() {
  return <div className="border-t border-border/40 my-1.5" />;
}
