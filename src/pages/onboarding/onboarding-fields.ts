// Definições de campos do formulário público de onboarding pós-contrato
// (fase 4 ClickSign), por produto — espelham os Typeforms originais
// (work-logs 2026-08-13 campos-type-form-usuarios.md).
//
// Data-driven: OnboardingFormPage renderiza qualquer FieldDef; adicionar campo
// = adicionar linha aqui. IDs são as chaves do jsonb gravado em
// automations.onboarding_form_responses — mudar id quebra histórico, não
// renomear depois de vivo.
//
// TODA pergunta visível é obrigatória (não há flag `required`): perguntas que
// só fazem sentido condicionalmente (cônjuge, filhos) usam showIf para nem
// aparecer. A checagem por formato reutiliza a validação dos cadastros de
// empresa/usuário: @/lib/br-cnpj (AddCompanyDialog), @/lib/br-phone e
// zod .email() (MaestroEnrollment); CPF valida dígitos verificadores (mesmo
// algoritmo do extract.ts das edge functions).

import { z } from "zod";
import { cnpjDigits, formatCNPJ, isValidCNPJ } from "@/lib/br-cnpj";
import { brPhoneToE164, formatBrPhoneDisplay, formatBrPhoneInput } from "@/lib/br-phone";
import { formatBRLInput, onlyDigits, parseBRLInteger } from "@/lib/createMyCompany";
import { SEGMENTS } from "@/components/maestro/enrollment-form-helpers";

export type FieldType =
  | "text"
  | "email"
  | "tel"
  | "date"
  | "number"
  | "textarea"
  /** Opções como cartões (uma tela, auto-avança). */
  | "select"
  | "radio"
  /** <select> nativo — para listas longas (ex.: segmentos do cadastro). */
  | "dropdown"
  | "file";

/** Formatos com máscara + validação próprias (checagem dos cadastros). */
export type FieldFormat =
  | "cnpj"
  | "cpf"
  | "phone"
  | "email"
  | "nome"
  | "cep"
  | "rg"
  /** Só dígitos inteiros (colaboradores, calçado) — onlyDigits do cadastro. */
  | "inteiro"
  /** Máscara bancária BRL do cadastro de empresa (formatBRLInput). */
  | "moeda";

export type PrefillKey = "nome" | "email" | "whatsapp" | "empresa" | "cnpj";

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  format?: FieldFormat;
  options?: string[];
  /** Preenchido com o dado extraído do contrato (travado na intro). */
  prefillKey?: PrefillKey;
  /** Campo só aparece quando outro campo tem um destes valores. */
  showIf?: { field: string; anyOf: string[] };
  /** type "file": qual signed upload URL usar (foto pessoal | logo). */
  uploadKind?: "foto" | "logo";
  placeholder?: string;
}

export interface SectionDef {
  title: string;
  description?: string;
  fields: FieldDef[];
}

const ESTADO_CIVIL = [
  "Solteiro(a)",
  "Casado(a)",
  "União estável",
  "Divorciado(a)",
  "Viúvo(a)",
];

const COM_CONJUGE = ["Casado(a)", "União estável"];

const QTD_FILHOS = ["Não tenho filhos", "1", "2", "3", "4 ou mais"];

// Filho N só aparece quando a quantidade escolhida o cobre — assim toda
// pergunta visível pode ser obrigatória sem forçar respostas inexistentes.
const FILHOS_FIELDS: FieldDef[] = [1, 2, 3, 4].flatMap((n) => [
  {
    id: `filho${n}_nome`,
    label: `Nome do filho(a) ${n}`,
    type: "text" as const,
    showIf: { field: "qtd_filhos", anyOf: QTD_FILHOS.slice(n) },
  },
  {
    id: `filho${n}_nascimento`,
    label: `Data de nascimento do filho(a) ${n}`,
    type: "date" as const,
    showIf: { field: "qtd_filhos", anyOf: QTD_FILHOS.slice(n) },
  },
]);

export const IRON_SECTIONS: SectionDef[] = [
  {
    title: "Seus dados",
    fields: [
      { id: "nome_completo", label: "Nome completo", type: "text", format: "nome", prefillKey: "nome" },
      { id: "whatsapp", label: "WhatsApp", type: "tel", format: "phone", prefillKey: "whatsapp", placeholder: "(61) 98888-8888" },
      { id: "email", label: "E-mail", type: "email", format: "email", prefillKey: "email" },
      { id: "nome_cracha", label: "Nome para o crachá", type: "text" },
      { id: "instagram", label: "Instagram", type: "text", placeholder: "@seuperfil" },
      { id: "sexo", label: "Sexo", type: "select", options: ["Masculino", "Feminino", "Prefiro não informar"] },
      { id: "rg", label: "RG", type: "text", format: "rg", placeholder: "00.000.000-0" },
      { id: "cpf", label: "CPF", type: "text", format: "cpf", placeholder: "000.000.000-00" },
      { id: "contato_emergencia", label: "Contato de emergência (nome e telefone)", type: "text" },
      { id: "data_nascimento", label: "Data de nascimento", type: "date" },
      { id: "estado_civil", label: "Estado civil", type: "select", options: ESTADO_CIVIL },
    ],
  },
  {
    title: "Endereço pessoal",
    fields: [
      { id: "endereco", label: "Endereço", type: "text" },
      { id: "endereco_complemento", label: "Complemento", type: "text" },
      { id: "cidade", label: "Cidade", type: "text" },
      { id: "estado", label: "Estado", type: "text" },
      { id: "cep", label: "CEP", type: "text", format: "cep", placeholder: "00000-000" },
      { id: "pais", label: "País", type: "text", placeholder: "Brasil" },
    ],
  },
  {
    title: "Família",
    fields: [
      {
        id: "nome_conjuge",
        label: "Nome do cônjuge",
        type: "text",
        showIf: { field: "estado_civil", anyOf: COM_CONJUGE },
      },
      {
        id: "idade_conjuge",
        label: "Idade do cônjuge",
        type: "number",
        format: "inteiro",
        showIf: { field: "estado_civil", anyOf: COM_CONJUGE },
      },
      {
        id: "data_nascimento_conjuge",
        label: "Data de nascimento do cônjuge",
        type: "date",
        showIf: { field: "estado_civil", anyOf: COM_CONJUGE },
      },
      { id: "qtd_filhos", label: "Quantos filhos você tem?", type: "select", options: QTD_FILHOS },
      ...FILHOS_FIELDS,
    ],
  },
  {
    title: "Sobre você",
    description: "Usamos essas informações para preparar sua experiência nos encontros presenciais.",
    fields: [
      { id: "hobbies", label: "Quais são os seus hobbies?", type: "textarea" },
      { id: "foto", label: "Envie uma foto sua para usarmos em alguns materiais", type: "file", uploadKind: "foto" },
      { id: "restricao_alimentar", label: "Possui alguma restrição alimentar?", type: "text" },
      { id: "necessidade_especial", label: "Possui alguma necessidade especial?", type: "text" },
      { id: "esportes", label: "Pratica esportes? Se sim, quais?", type: "text" },
      { id: "tamanho_camiseta", label: "Tamanho de camiseta", type: "select", options: ["PP", "P", "M", "G", "GG", "XG", "XXG"] },
      { id: "numero_calcado", label: "Número de calçado", type: "number", format: "inteiro" },
      { id: "estilo_musical", label: "Estilo musical preferido", type: "text" },
    ],
  },
  {
    title: "Sua empresa",
    fields: [
      { id: "nome_empresa", label: "Nome da empresa", type: "text", format: "nome", prefillKey: "empresa" },
      { id: "cnpj", label: "CNPJ", type: "text", format: "cnpj", prefillKey: "cnpj", placeholder: "00.000.000/0000-00" },
      { id: "inscricao_estadual", label: "Inscrição estadual", type: "text" },
      { id: "telefone_empresa", label: "Telefone da empresa", type: "tel", format: "phone", placeholder: "(61) 3333-3333" },
      { id: "funcao_empresa", label: "Sua função na empresa", type: "text" },
      { id: "qtd_colaboradores", label: "Quantidade de colaboradores", type: "number", format: "inteiro" },
      { id: "faturamento_ultimo_ano", label: "Qual foi o seu faturamento no último ano?", type: "text", format: "moeda", placeholder: "0,00" },
      { id: "expectativa_faturamento", label: "Qual é a sua expectativa de faturamento para esse ano?", type: "text", format: "moeda", placeholder: "0,00" },
      { id: "logo", label: "Envie a logo da sua empresa", type: "file", uploadKind: "logo" },
      { id: "resumo_empresa", label: "Escreva um breve resumo do que a sua empresa faz", type: "textarea" },
    ],
  },
  {
    title: "Endereço da empresa",
    fields: [
      { id: "empresa_endereco", label: "Endereço", type: "text" },
      { id: "empresa_complemento", label: "Complemento", type: "text" },
      { id: "empresa_cidade", label: "Cidade", type: "text" },
      { id: "empresa_estado", label: "Estado", type: "text" },
      { id: "empresa_cep", label: "CEP", type: "text", format: "cep", placeholder: "00000-000" },
      { id: "empresa_pais", label: "País", type: "text", placeholder: "Brasil" },
    ],
  },
];

export const VANGUARD_SECTIONS: SectionDef[] = [
  {
    title: "Seus dados",
    fields: [
      { id: "nome_completo", label: "Nome completo", type: "text", format: "nome", prefillKey: "nome" },
      { id: "email", label: "E-mail", type: "email", format: "email", prefillKey: "email" },
      { id: "whatsapp", label: "Telefone / WhatsApp", type: "tel", format: "phone", prefillKey: "whatsapp", placeholder: "(61) 98888-8888" },
      { id: "instagram_pessoal", label: "Instagram pessoal", type: "text", placeholder: "@seuperfil" },
      { id: "foto", label: "Nos mande alguma foto sua que você goste, para usarmos em nossos materiais", type: "file", uploadKind: "foto" },
      { id: "data_nascimento", label: "Sua data de nascimento", type: "date" },
      { id: "endereco_residencial", label: "Endereço residencial", type: "text" },
      { id: "hobbies", label: "Cite 3 hobbies seus", type: "textarea" },
      { id: "estado_civil", label: "Estado civil", type: "select", options: ESTADO_CIVIL },
      { id: "qtd_filhos", label: "Tem filhos? Se sim, quantos?", type: "select", options: QTD_FILHOS },
    ],
  },
  {
    title: "Sua empresa",
    fields: [
      { id: "nome_empresa", label: "Nome da empresa", type: "text", format: "nome", prefillKey: "empresa" },
      { id: "cnpj", label: "CNPJ", type: "text", format: "cnpj", prefillKey: "cnpj", placeholder: "00.000.000/0000-00" },
      { id: "instagram_empresa", label: "Instagram da empresa", type: "text" },
      { id: "indicacao", label: "Alguém te indicou o Vanguard ou a BRL Educação?", type: "text" },
      { id: "idade_empresa", label: "Quantos anos sua empresa tem?", type: "number", format: "inteiro", placeholder: "5" },
      { id: "qtd_unidades", label: "Quantas unidades a empresa possui?", type: "number", format: "inteiro", placeholder: "1" },
      { id: "endereco_matriz", label: "Qual o endereço da matriz?", type: "text" },
      { id: "tem_socios", label: "Você tem sócios? Se sim, quantos?", type: "number", format: "inteiro", placeholder: "0" },
      { id: "segmento", label: "Qual segmento / ramo da empresa?", type: "dropdown", options: [...SEGMENTS] },
      { id: "descricao_servicos", label: "Faça uma breve descrição sobre seus serviços / produtos", type: "textarea" },
      { id: "faturamento_medio_2025", label: "Qual a média de faturamento mensal de 2025?", type: "text", format: "moeda", placeholder: "0,00" },
      { id: "previsao_faturamento_2026", label: "Qual a previsão de faturamento para 2026?", type: "text", format: "moeda", placeholder: "0,00" },
      { id: "qtd_colaboradores", label: "Quantos colaboradores a empresa possui?", type: "number", format: "inteiro" },
      { id: "ticket_medio", label: "Qual é o ticket médio da empresa?", type: "text", format: "moeda", placeholder: "0,00" },
    ],
  },
  {
    title: "Expectativas",
    fields: [
      { id: "maiores_dores", label: "Cite as três maiores dores do seu negócio hoje", type: "textarea" },
      { id: "expectativas_vanguard", label: "Como você acha que o Vanguard poderá te ajudar? Quais são suas expectativas com o programa?", type: "textarea" },
      { id: "ja_participou_brl", label: "Já participou de algum outro programa ou evento da BRL Educação?", type: "text" },
      { id: "complemento", label: "Deseja complementar alguma informação?", type: "textarea" },
    ],
  },
];

export const SECTIONS_BY_PRODUCT: Record<string, SectionDef[]> = {
  iron: IRON_SECTIONS,
  vanguard: VANGUARD_SECTIONS,
};

export const PRODUCT_TITLE: Record<string, string> = {
  iron: "IRON BUSINESS",
  vanguard: "Programa Vanguard I.E",
};

// ─── Máscara / validação / normalização (checagem dos cadastros) ─────────

/** Só os dígitos, no máximo 11 (espelho do cnpjDigits em @/lib/br-cnpj). */
export function cpfDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 11);
}

/** Máscara progressiva pro input: "000.000.000-00". */
export function formatCPF(value: string): string {
  const d = cpfDigits(value);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** Dígitos verificadores do CPF — mesmo algoritmo do extract.ts das edges. */
export function isValidCPF(value: string): boolean {
  const d = cpfDigits(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    if (((sum * 10) % 11) % 10 !== Number(d[len])) return false;
  }
  return true;
}

/** Só os dígitos do CEP, no máximo 8. */
export function cepDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 8);
}

/** Máscara progressiva pro input: "00000-000". */
export function formatCEP(value: string): string {
  const d = cepDigits(value);
  return d.length <= 5 ? d : `${d.slice(0, 5)}-${d.slice(5)}`;
}

/** RG: dígitos + eventual X final (dígito verificador), no máximo 9. */
export function rgChars(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^0-9X]/g, "")
    .replace(/X(?=.)/g, "")
    .slice(0, 9);
}

/** Máscara progressiva pro input: "00.000.000-0". */
export function formatRG(value: string): string {
  const c = rgChars(value);
  if (c.length <= 2) return c;
  if (c.length <= 5) return `${c.slice(0, 2)}.${c.slice(2)}`;
  if (c.length <= 8) return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5)}`;
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}-${c.slice(8)}`;
}

// Mesma checagem de e-mail do cadastro de usuário (MaestroEnrollment).
const emailSchema = z.string().trim().email();

/** Máscara aplicada a cada tecla, conforme o formato do campo. */
export function maskFieldValue(field: FieldDef, raw: string): string {
  switch (field.format) {
    case "cnpj":
      return formatCNPJ(raw);
    case "cpf":
      return formatCPF(raw);
    case "phone":
      return formatBrPhoneInput(raw);
    case "cep":
      return formatCEP(raw);
    case "rg":
      return formatRG(raw);
    case "inteiro":
      return onlyDigits(raw);
    case "moeda":
      return formatBRLInput(raw);
    default:
      return raw;
  }
}

/**
 * Valida a resposta de um campo visível (todas as perguntas são
 * obrigatórias). Retorna a mensagem de erro, ou null quando ok.
 */
export function validateField(field: FieldDef, value: string): string | null {
  const v = (value ?? "").trim();
  if (!v) return "Este campo é obrigatório.";
  switch (field.format) {
    case "email":
      return emailSchema.safeParse(v).success ? null : "E-mail inválido.";
    case "phone":
      return brPhoneToE164(v) ? null : "Telefone inválido — informe DDD + número.";
    case "cnpj":
      return isValidCNPJ(v) ? null : "CNPJ inválido — confira os 14 dígitos.";
    case "cpf":
      return isValidCPF(v) ? null : "CPF inválido — confira os dígitos.";
    case "cep":
      return cepDigits(v).length === 8 ? null : "CEP inválido — confira os 8 dígitos.";
    case "nome":
      return v.length >= 2 ? null : "Muito curto — confira o preenchimento.";
    default:
      return null;
  }
}

/**
 * Normaliza para o formato de storage dos cadastros: CNPJ/CPF/CEP/RG só
 * dígitos, telefone E.164 (+55...), e-mail minúsculo, moeda em reais
 * inteiros (parseBRLInteger, como as colunas monetárias do cadastro).
 */
export function normalizeFieldValue(field: FieldDef, value: string): string {
  const v = (value ?? "").trim();
  switch (field.format) {
    case "cnpj":
      return cnpjDigits(v);
    case "cpf":
      return cpfDigits(v);
    case "cep":
      return cepDigits(v);
    case "rg":
      return rgChars(v);
    case "phone":
      return brPhoneToE164(v) ?? v;
    case "email":
      return v.toLowerCase();
    case "moeda": {
      const n = parseBRLInteger(v);
      return n === null ? v : String(n);
    }
    default:
      return v;
  }
}

/**
 * Inverso do normalizeFieldValue: valor JÁ gravado em
 * automations.onboarding_form_responses → texto mascarado, do jeito que o
 * cliente digitou. Usado pela aba Onboarding do Hub, que exibe e reedita as
 * respostas (exibir "+5561983859034" ou "20000" para o CS seria hostil).
 *
 * Moeda é o caso torto: o storage guarda REAIS INTEIROS ("20000"), e
 * formatBRLInput lê os dígitos como centavos — daí o "00" no fim. Valores
 * antigos com centavos caem no ramo genérico e são remascarados como vieram.
 */
export function displayFieldValue(field: FieldDef, stored: string): string {
  const v = (stored ?? "").trim();
  if (!v) return "";
  switch (field.format) {
    case "cnpj":
      return formatCNPJ(v);
    case "cpf":
      return formatCPF(v);
    case "cep":
      return formatCEP(v);
    case "rg":
      return formatRG(v);
    case "phone":
      return formatBrPhoneDisplay(v);
    case "moeda": {
      // formatBRLInput come os zeros à esquerda e devolve "" para "0" — um
      // faturamento zerado gravado não pode virar campo em branco na tela.
      const masked = /^\d+$/.test(v) ? formatBRLInput(`${v}00`) : formatBRLInput(v);
      return masked || "0,00";
    }
    default:
      return v;
  }
}

/**
 * Campo visível dado o estado atual das respostas (showIf). O formulário
 * público avalia isto a cada tela; o Hub precisa da mesma regra para não
 * mostrar (nem gravar) pergunta de cônjuge de quem é solteiro.
 */
export function isFieldVisible(
  field: FieldDef,
  values: Record<string, string>,
): boolean {
  if (!field.showIf) return true;
  return field.showIf.anyOf.includes(values[field.showIf.field] ?? "");
}
