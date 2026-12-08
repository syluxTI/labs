// Helpers para os 3 cards de detalhe do contato (Pessoal / Empresa / Programa)
// na página AdminEmpresaDetalhe. Mirror do layout do BRL Mail:
//   - cada card tem standards (sempre mostradas, mesmo se vazias)
//   - depois custom_fields filtradas e ORDENADAS pela priority regex list
//   - formato visual respeita custom_fields._formats (currency/date/url/etc.)

export type FieldFormat =
  | "text"
  | "long_text"
  | "number"
  | "currency"
  | "date"
  | "url"
  | "email"
  | "phone";

export type CardSection = "personal" | "company" | "program";

export interface CustomField {
  key: string;
  label: string;
  value: string;
  format: FieldFormat;
}

// Priority regex lists — index menor = aparece mais cedo no card.
// Casamento case-insensitive contra a key snake_case do custom_fields.
const PERSONAL_PRIORITY: RegExp[] = [
  /primeiro_nome|nome_completo|apelido|nickname/i,
  /nascimento|aniversari|birthday|idade|age|dob/i,
  /sexo|genero|gender|pronomes/i,
  /estado_civil|marital/i,
  /conjuge|spouse|esposa|esposo|parceir/i,
  /tem_filhos|^filhos$|qtd_filhos|num_filhos|quantos_filhos|children_count|tem_crianca|tem_dependente/i,
  /nome_filho|filho_nome|filhos_nome|children_names|nome_da_crianca|nome_dependente/i,
  /idade_filho|data_nascimento_filho|filho_nasc|children_birthday|nascimento_crianca/i,
  /escolaridade|formacao_academica|education_level|graduacao|pos_graduacao|mba/i,
  /cpf|^rg$|documento|passport|passaporte/i,
  /^cep$|^zip/i,
  /endereco|^address$|^rua$|street|bairro|complemento|numero_casa/i,
  /cidade|^city/i,
  /^estado$|state(?!_civil)|pais|country|^uf$/i,
  /linkedin|instagram|twitter|facebook|tiktok|youtube|social/i,
];

const COMPANY_PRIORITY: RegExp[] = [
  /razao_social|fantasia|nome_empresa|nome_fantasia/i,
  /cnpj|inscricao_estadual|^ie$|ie_empresa/i,
  /^cargo$|^role$|funcao|profissao|^position$|titulo_cargo|titulo_profissional|sua_funcao/i,
  /departamento|department|^area$|equipe_atual/i,
  /^setor$|sector|industria|industry|segmento_empresa|segmento_/i,
  /colab|funcionarios|employees|headcount|tamanho_empresa|tamanho_equipe|tamanho_time/i,
  /receita|faturamento|^revenue$|^mrr$|^arr$|ticket_medio_empresa|ticket_medio_da_empresa|volume_negocios/i,
  /website|site_empresa|url_empresa/i,
  /tempo_empresa|tenure_empresa|tempo_de_empresa|quantos_anos_sua_empresa/i,
];

const PROGRAM_PRIORITY: RegExp[] = [
  /salus|vanguard|focus|turbo|experience|iron|^core$|^brl$|brl_program/i,
  /^programa$|curso|^course$|formacao|formation/i,
  /turma|^class$|modulo|^module$|aula|lecture/i,
  /matricula|enroll|aluno|student|status_aluno|estagio_aluno/i,
  /contrato|contract/i,
  /^kit$|entrega_kit|envio_kit|kit_enviado/i,
  /emissao_de_nf|emissao_nota|nota_fiscal/i,
  /mentoria|mentoring|coach|onboard/i,
  /progresso|progress|conclusao|completion|^nota$|grade|score/i,
  /certificado|certificate|premio|award/i,
  /lead_score|conversao|conversion|^roi$|ticket_compra|jornada|journey|funil|funnel|^stage$|origem_lead|fonte_lead|playbook/i,
];

// Match a key against a priority list; returns index (0..n-1) or -1 if no match.
function priorityFor(key: string, regexes: RegExp[]): number {
  for (let i = 0; i < regexes.length; i++) {
    if (regexes[i].test(key)) return i;
  }
  return -1;
}

// Determina em qual card uma key de custom_fields se encaixa. Ordem de
// tentativa: programa primeiro (mais específico), depois empresa, depois
// pessoal. Se nenhuma regex bate, retorna null (não exibe).
export function classifyCustomKey(key: string): CardSection | null {
  if (key.startsWith("_")) return null;
  if (priorityFor(key, PROGRAM_PRIORITY) >= 0) return "program";
  if (priorityFor(key, COMPANY_PRIORITY) >= 0) return "company";
  if (priorityFor(key, PERSONAL_PRIORITY) >= 0) return "personal";
  return null;
}

const PRIORITY_BY_SECTION: Record<CardSection, RegExp[]> = {
  personal: PERSONAL_PRIORITY,
  company: COMPANY_PRIORITY,
  program: PROGRAM_PRIORITY,
};

export function customFieldsByCard(customFields: Record<string, unknown> | null | undefined): {
  personal: CustomField[];
  company: CustomField[];
  program: CustomField[];
} {
  const buckets: Record<CardSection, CustomField[]> = {
    personal: [],
    company: [],
    program: [],
  };
  if (!customFields) return buckets;

  const formats =
    (customFields._formats as Record<string, FieldFormat> | undefined) ?? {};

  for (const [key, raw] of Object.entries(customFields)) {
    if (key.startsWith("_")) continue;
    if (raw == null || raw === "") continue;

    const section = classifyCustomKey(key);
    if (!section) continue;

    const format = (formats[key] as FieldFormat | undefined) ?? "text";
    buckets[section].push({
      key,
      label: humanizeKey(key),
      value: String(raw),
      format,
    });
  }

  for (const section of ["personal", "company", "program"] as const) {
    const regexes = PRIORITY_BY_SECTION[section];
    buckets[section].sort(
      (a, b) => priorityFor(a.key, regexes) - priorityFor(b.key, regexes),
    );
  }

  return buckets;
}

// snake_case → Title Case ("nome_da_empresa" → "Nome da Empresa")
const STOPWORDS = new Set(["de", "da", "do", "das", "dos", "e", "a", "o"]);
export function humanizeKey(key: string): string {
  return key
    .split("_")
    .map((word, i) => {
      if (i > 0 && STOPWORDS.has(word.toLowerCase())) return word.toLowerCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

// Render value pra exibição. Texto cru pra text/number; formatado pros outros.
export function formatValue(value: string, format: FieldFormat): string {
  if (!value) return "";
  switch (format) {
    case "currency": {
      const n = Number(
        value
          .replace(/[^\d,.-]/g, "")
          .replace(/\.(?=\d{3}(?:[^\d]|$))/g, "")
          .replace(",", "."),
      );
      if (!isFinite(n) || isNaN(n)) return value;
      return new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        maximumFractionDigits: 2,
      }).format(n);
    }
    case "date": {
      // Aceita ISO (YYYY-MM-DD), ISO datetime, "DD/MM/YYYY"
      let d: Date;
      const ddmmyyyy = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (ddmmyyyy) {
        d = new Date(`${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`);
      } else {
        d = new Date(value);
      }
      if (isNaN(d.getTime())) return value;
      return d.toLocaleDateString("pt-BR");
    }
    case "phone": {
      const digits = value.replace(/\D/g, "");
      if (digits.length >= 12 && digits.startsWith("55")) {
        const r = digits.slice(2);
        return `+55 (${r.slice(0, 2)}) ${r.slice(2, 7)}-${r.slice(7)}`;
      }
      if (digits.length === 11) {
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
      }
      if (digits.length === 10) {
        return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
      }
      return value;
    }
    default:
      return value;
  }
}

// Constrói o href clicável pra um value de formato `url` (incluindo handles
// soltos de instagram tipo "@fulano" ou "fulano" sem protocolo).
export function buildUrlHref(value: string): string {
  const v = value.trim().replace(/^'+/, ""); // alguns vêm com apóstrofo
  if (/^https?:\/\//i.test(v)) return v;
  if (v.startsWith("@")) return `https://instagram.com/${v.slice(1)}`;
  if (/^[a-z0-9._]+$/i.test(v) && v.length < 40) {
    // handle solto, assume instagram (fonte mais comum no BRL Mail)
    return `https://instagram.com/${v}`;
  }
  return `https://${v.replace(/^\/\//, "")}`;
}
