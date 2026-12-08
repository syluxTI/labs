import { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Loader2,
  UserPlus,
  Award,
  Trophy,
  UserCog,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useAddableMatchCandidates,
  useAddMatchMemberFromContact,
  useAddExternalMatchMember,
  type AddableCandidate,
  type ExternalMemberInput,
} from "@/hooks/match";

// "Adicionar membro" no top-right de /match/admin/membros.
//   1) Iron Business / Vanguard → lista searchable de quem ainda não tá no
//      Match (vinda da merge BRL Mail). Click adiciona em sequência.
//   2) Cliente Produto → form que cria company stub + match.profile pendente.

type AddMode = null | "vanguard" | "iron" | "external";

export function AddMemberMenu() {
  const [mode, setMode] = useState<AddMode>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" className="gap-1.5">
            <Plus className="w-4 h-4" />
            Adicionar membro
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>Tipo</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setMode("iron")} className="gap-2">
            <Trophy className="w-4 h-4 text-muted-foreground" />
            Iron Business
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setMode("vanguard")} className="gap-2">
            <Award className="w-4 h-4 text-muted-foreground" />
            Vanguard
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setMode("external")} className="gap-2">
            <UserCog className="w-4 h-4 text-muted-foreground" />
            Cliente Produto
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {(mode === "iron" || mode === "vanguard") && (
        <AddFromProgramDialog
          program={mode}
          onClose={() => setMode(null)}
        />
      )}
      {mode === "external" && (
        <AddExternalDialog onClose={() => setMode(null)} />
      )}
    </>
  );
}

// ============================================================================
// Dialog: lista searchable dos candidatos Iron/Vanguard ainda fora do Match
// ============================================================================

function AddFromProgramDialog({
  program,
  onClose,
}: {
  program: "vanguard" | "iron";
  onClose: () => void;
}) {
  const candidates = useAddableMatchCandidates(program);
  const addMutation = useAddMatchMemberFromContact();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = candidates.data ?? [];
    if (!q) return list;
    return list.filter((c) => {
      const hay = [c.name, c.trading_name, c.company_name, c.email]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [candidates.data, search]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            Adicionar membro {program === "iron" ? "Iron Business" : "Vanguard"}
          </DialogTitle>
          <DialogDescription>
            {candidates.isLoading
              ? "Carregando candidatos…"
              : `${filtered.length} disponíve${filtered.length === 1 ? "l" : "is"} pra adicionar. Clique pra inserir no Match.`}
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar nome ou empresa…"
            className="pl-9"
            autoFocus
          />
        </div>

        <div className="flex-1 overflow-y-auto -mx-6 px-6 divide-y">
          {candidates.isLoading ? (
            <div className="space-y-2 py-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground text-center">
              {search
                ? "Nenhum candidato bate com sua busca."
                : "Todos os contatos desse programa já estão no Match (ou não têm empresa vinculada)."}
            </p>
          ) : (
            filtered.map((c) => (
              <CandidateRow
                key={c.contact_id}
                candidate={c}
                program={program}
                onAdd={() => addMutation.mutate({ candidate: c, program })}
                pending={addMutation.isPending}
              />
            ))
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CandidateRow({
  candidate,
  onAdd,
  pending,
}: {
  candidate: AddableCandidate;
  program: "vanguard" | "iron";
  onAdd: () => void;
  pending: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={pending}
      className="w-full flex items-center justify-between gap-2 py-3 text-left hover:bg-accent/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{candidate.name}</p>
        <p className="text-xs text-muted-foreground truncate">
          {candidate.trading_name || candidate.company_name || candidate.email}
        </p>
        {!candidate.user_id && (
          <Badge variant="outline" className="mt-1 text-[10px]">
            sem login
          </Badge>
        )}
      </div>
      <UserPlus className="w-4 h-4 text-muted-foreground shrink-0" />
    </button>
  );
}

// ============================================================================
// Dialog: form de Cliente Produto
// ============================================================================

const EMPTY_EXTERNAL: ExternalMemberInput = {
  name: "",
  email: "",
  whatsapp: "",
  company_name: "",
  bio: "",
  offering: "",
  looking_for: "",
};

function AddExternalDialog({ onClose }: { onClose: () => void }) {
  const addMutation = useAddExternalMatchMember();
  const [form, setForm] = useState<ExternalMemberInput>(EMPTY_EXTERNAL);

  const setField = <K extends keyof ExternalMemberInput>(
    field: K,
    value: ExternalMemberInput[K],
  ) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addMutation.mutateAsync(form);
      onClose();
    } catch {
      // toast já tratado no onError
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Cadastrar Cliente Produto</DialogTitle>
          <DialogDescription>
            Não vem dos programas Iron/Vanguard. Fica pendente até CS confirmar
            pagamento e ativar pelo toggle da lista.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ext-name">Nome *</Label>
              <Input
                id="ext-name"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                required
                autoFocus
              />
            </div>
            <div>
              <Label htmlFor="ext-email">Email *</Label>
              <Input
                id="ext-email"
                type="email"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="ext-whatsapp">WhatsApp (E.164) *</Label>
              <Input
                id="ext-whatsapp"
                value={form.whatsapp}
                onChange={(e) => setField("whatsapp", e.target.value)}
                placeholder="+5511999991234"
                required
              />
              <p className="text-[10px] text-muted-foreground mt-1">
                <code>+</code> + código do país + DDD + número (sem espaços).
              </p>
            </div>
            <div>
              <Label htmlFor="ext-company">Empresa *</Label>
              <Input
                id="ext-company"
                value={form.company_name}
                onChange={(e) => setField("company_name", e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="ext-bio">Bio</Label>
            <Textarea
              id="ext-bio"
              value={form.bio}
              onChange={(e) => setField("bio", e.target.value)}
              rows={3}
              placeholder="Curta descrição do que a pessoa/empresa faz…"
            />
          </div>

          <div>
            <Label htmlFor="ext-offering">O que ofereço</Label>
            <Input
              id="ext-offering"
              value={form.offering}
              onChange={(e) => setField("offering", e.target.value)}
              placeholder="Consultoria, software, eventos (vírgula entre itens)"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              Categorias separadas por vírgula. Cada item vira tag de perfil.
            </p>
          </div>

          <div>
            <Label htmlFor="ext-looking">O que procuro</Label>
            <Textarea
              id="ext-looking"
              value={form.looking_for}
              onChange={(e) => setField("looking_for", e.target.value)}
              rows={2}
              placeholder="Tipo de parceria / cliente / fornecedor que procuro no Match…"
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={addMutation.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={addMutation.isPending} className="gap-1.5">
              {addMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserCog className="w-4 h-4" />
              )}
              Cadastrar pendente
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
