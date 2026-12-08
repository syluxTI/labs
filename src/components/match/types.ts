// Hand-written types for match_vanguard_* tables.
// (types.ts is auto-generated and won't pick up the new tables until the
// schema regen runs against the deployed migration.)

export interface MatchTag {
  id: string;
  name: string;
  name_normalized: string;
}

export interface MatchIndustry {
  id: string;
  name: string;
  name_normalized: string;
}

export interface BrlMatchProductImage {
  id: string;
  product_id: string;
  url: string;
  sort_order: number;
}

/**
 * Versão "form" da imagem — sem id/product_id quando ainda não persistiu.
 * O sort_order vem do índice da lista local; a posição 0 é a principal.
 */
export interface MatchProductImageFormData {
  id?: string;
  url: string;
  sort_order: number;
}

export const MATCH_PRODUCT_STATUSES = ["active", "paused", "archived"] as const;
export type MatchProductStatus = (typeof MATCH_PRODUCT_STATUSES)[number];

export const MATCH_PRODUCT_STATUS_LABELS: Record<MatchProductStatus, string> = {
  active: "Ativo",
  paused: "Pausado",
  archived: "Arquivado",
};

export interface BrlMatchProduct {
  id: string;
  profile_id: string;
  name: string;
  description: string | null;
  /** Categoria livre — agrupa produtos no filtro de busca. */
  category: string | null;
  /** active = visível pra todos; paused/archived = só dono e staff veem. */
  status: MatchProductStatus;
  /** Preço em BRL (inteiro, sem centavos). Mesmo padrão do Maestro. */
  price: number | null;
  /** URL externa pra comprar o produto. Mostrado como botão "Comprar" no detalhe. */
  external_url: string | null;
  /** Imagens ordenadas por sort_order ASC. A primeira é a principal. */
  images: BrlMatchProductImage[];
  sort_order: number;
}

/**
 * Versão "form" do produto. `id` aparece quando o produto já existe no banco
 * (carregado de initial ou salvo individualmente nesta sessão). Sem id = novo.
 */
export interface MatchProductFormData {
  /** Presente quando o produto já existe no banco. Ausente = a inserir. */
  id?: string;
  name: string;
  description: string | null;
  category: string | null;
  status: MatchProductStatus;
  price: number | null;
  external_url: string | null;
  images: MatchProductImageFormData[];
}

export interface BrlMatchProfile {
  id: string;
  company_id: string;
  /** Nome customizado pra exibição no BRL Match. Quando null, usa o nome global da empresa. */
  display_name: string | null;
  pitch: string | null;
  /** @deprecated substituído por `tags`; mantido só pra compatibilidade. */
  categories: string[];
  tags: MatchTag[];
  industry: MatchIndustry | null;
  industry_id: string | null;
  looking_for: string | null;
  /** Programa BRL do membro. Admin-only edit; visível no card e filtro staff. */
  program: MatchProgram | null;
  /** Logo / avatar da empresa. Continua exibido como quadrado/round. */
  featured_image_url: string | null;
  /** Banner horizontal (~3:1), exibido no topo do card e do profile dialog. */
  banner_image_url: string | null;
  /** Produtos cadastrados pelo cliente. Sempre array (vazio se nenhum). */
  products: BrlMatchProduct[];
  whatsapp_contact: string | null;
  email_contact: string | null;
  website: string | null;
  instagram: string | null;
  google_place_id: string | null;
  google_place_name: string | null;
  google_place_address: string | null;
  google_place_url: string | null;
  place_ra: string | null;
  is_published: boolean;
  unpublished_at: string | null;
  last_edited_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BrlMatchProfileWithCompany extends BrlMatchProfile {
  company?: {
    id: string;
    name: string | null;
    trading_name: string | null;
    logo_url: string | null;
    segment: string | null;
    website: string | null;
    instagram_handle: string | null;
  } | null;
}

export type MatchInterestStatus = "pending" | "mutual" | "contacted" | "dismissed";

export type MatchDealStatus = "pending" | "closed" | "not_closed";

export interface BrlMatchInterest {
  id: string;
  from_company_id: string;
  to_company_id: string;
  from_user_id: string | null;
  status: MatchInterestStatus;
  /** Produto que motivou a solicitação. NULL quando o match foi disparado no perfil inteiro. */
  listing_id: string | null;
  notified_at: string | null;
  mutual_at: string | null;
  read_at: string | null;
  created_at: string;
  /** Estado do negócio acordado entre as partes (independente do status técnico do match). */
  deal_status: MatchDealStatus;
  /** Valor da transação em BRL (apenas quando deal_status='closed'). */
  deal_amount: number | null;
  deal_updated_at: string | null;
  deal_updated_by: string | null;
}

export interface SendMatchResponse {
  success: boolean;
  isMutual: boolean;
  recipientName: string;
  recipientContact: { whatsapp: string | null; email: string | null };
}

export const MATCH_PROGRAMS = ["vanguard", "iron", "external"] as const;
export type MatchProgram = (typeof MATCH_PROGRAMS)[number];

export const MATCH_PROGRAM_LABELS: Record<MatchProgram, string> = {
  vanguard: "Vanguard",
  iron: "Iron Business",
  // Slug DB continua "external" (mnemônico); UI mostra "Cliente Produto".
  external: "Cliente Produto",
};

export interface MatchProfileFormData {
  display_name: string | null;
  pitch: string | null;
  /** IDs do catálogo (match_vanguard_tags.id). Só staff edita. */
  tag_ids: string[];
  /** ID da indústria escolhida (match_vanguard_industries.id) ou null. Só staff edita. */
  industry_id: string | null;
  looking_for: string | null;
  /** Programa BRL do membro. Só admin edita. */
  program: MatchProgram | null;
  featured_image_url: string | null;
  banner_image_url: string | null;
  /** Produtos cadastrados — lista local, persistida na tabela match_vanguard_profile_products no save. */
  products: MatchProductFormData[];
  whatsapp_contact: string | null;
  email_contact: string | null;
  website: string | null;
  instagram: string | null;
  google_place_id: string | null;
  google_place_name: string | null;
  google_place_address: string | null;
  google_place_url: string | null;
  place_ra: string | null;
  is_published: boolean;
}
