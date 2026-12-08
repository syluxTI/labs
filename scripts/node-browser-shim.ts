// O client do Supabase (src/integrations/supabase/client.ts) é de browser e lê
// localStorage no import. Scripts de Node que importam código de src/ (mesmo
// só helpers puros) arrastam esse módulo — este shim precisa vir ANTES deles.
const store = new Map<string, string>();
if (typeof (globalThis as Record<string, unknown>).localStorage === "undefined") {
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
}
export {};
