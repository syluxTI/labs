import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { SEGMENTS } from "@/components/maestro/enrollment-form-helpers";

// Combobox de segmento com busca (BRL-310): o cliente digita para filtrar a
// lista canônica (SEGMENTS) em vez de scrollar. A busca ignora acentos
// ("saude" acha "Saúde e Odontologia"). Se nada bater, o texto digitado pode
// virar segmento livre ("Outro"), que também abre um campo de texto.

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

interface SegmentComboboxProps {
  id: string;
  /** Segmento atual (texto livre quando usingOutro). */
  value: string;
  /** true quando o segmento é texto livre ("Outro"). */
  usingOutro: boolean;
  onChange: (value: string, usingOutro: boolean) => void;
}

export function SegmentCombobox({ id, value, usingOutro, onChange }: SegmentComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const pick = (segment: string, outro: boolean) => {
    onChange(segment, outro);
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
          >
            <span
              className={cn(
                "truncate",
                !value && !usingOutro && "text-muted-foreground",
              )}
            >
              {usingOutro ? "Outro" : value || "Selecione ou busque o segmento"}
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
          <Command
            filter={(itemValue, s) =>
              normalize(itemValue).includes(normalize(s)) ? 1 : 0
            }
          >
            <CommandInput
              placeholder="Digite para buscar…"
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              <CommandEmpty className="p-1">
                <button
                  type="button"
                  className="w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent"
                  onClick={() => pick(search.trim(), true)}
                >
                  Nenhum segmento encontrado — usar “{search.trim()}”
                </button>
              </CommandEmpty>
              <CommandGroup>
                {SEGMENTS.map((s) => (
                  <CommandItem
                    key={s}
                    value={s}
                    onSelect={() => pick(s === "Outro" ? "" : s, s === "Outro")}
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4",
                        (usingOutro ? s === "Outro" : s === value)
                          ? "opacity-100"
                          : "opacity-0",
                      )}
                    />
                    {s}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {usingOutro && (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value, true)}
          placeholder="Qual?"
          maxLength={120}
        />
      )}
    </div>
  );
}
