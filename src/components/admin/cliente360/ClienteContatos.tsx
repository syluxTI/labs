import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Crown, ShieldCheck, Users } from "lucide-react";
import { ContactDetailsCards } from "./ContactDetailsCards";

// Tab "Contatos" em AdminEmpresaDetalhe: lista os company_contacts da empresa
// e, pra cada um, renderiza os 3 cards (Pessoal/Empresa/Programa) em layout
// stack vertical. Read-only — edição vem em PR separado.

interface ContactRow {
  id: string;
  name: string;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  is_primary?: boolean | null;
  is_decision_maker?: boolean | null;
  custom_fields?: Record<string, unknown> | null;
}

interface CompanyLike {
  name?: string | null;
  trading_name?: string | null;
  number_employees?: string | null;
  current_monthly_revenue?: number | null;
}

interface Props {
  contacts: ContactRow[];
  company?: CompanyLike | null;
}

export function ClienteContatos({ contacts, company }: Props) {
  if (!contacts || contacts.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Users className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
          <p className="text-sm text-muted-foreground">
            Nenhum contato cadastrado para essa empresa.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {contacts.map((contact) => {
        const fullName =
          [contact.name, contact.last_name].filter(Boolean).join(" ") ||
          contact.email ||
          "(sem nome)";
        return (
          <section key={contact.id} className="space-y-2.5">
            <header className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-foreground">{fullName}</h3>
              {contact.role && (
                <Badge variant="outline" className="text-[10px] capitalize">
                  {contact.role}
                </Badge>
              )}
              {contact.is_primary && (
                <Badge className="text-[10px] gap-1 bg-[#93000E] hover:bg-[#7a000c] text-white">
                  <Crown className="w-2.5 h-2.5" />
                  Principal
                </Badge>
              )}
              {contact.is_decision_maker && (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Decisor
                </Badge>
              )}
            </header>
            <ContactDetailsCards contact={contact} company={company} />
          </section>
        );
      })}
    </div>
  );
}
