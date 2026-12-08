/**
 * Rota da página completa de uma empresa no Vanguard, conforme o papel de
 * quem está logado. Espelha o `VanguardDispatch`: admin e diretor usam o
 * portal admin (`/vanguard/empresas/:id`), consultor e CS o portal do
 * consultor (`/vanguard/empresa/:id`). Antes o caminho era decidido pelo
 * `readOnly` do painel, e no Hub (onde o painel abre sem readOnly) o
 * "Ver detalhes" mandava consultor/CS para a rota admin, que não existe no
 * portal deles.
 */
export type VanguardStaffRole = "admin" | "director" | "consultant" | "cs" | "client";

export function vanguardEmpresaPath(role: VanguardStaffRole | null | undefined, companyId: string): string {
  return role === "admin" || role === "director"
    ? `/vanguard/empresas/${companyId}`
    : `/vanguard/empresa/${companyId}`;
}
