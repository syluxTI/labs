import { useState } from "react";
import { IndicadorMensal } from "@/contexts/ClientContext";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogDescription
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  TrendingUp, 
  DollarSign,
  Users,
  Heart
} from "lucide-react";

interface IndicadoresModalProps {
  indicadoresMensais: IndicadorMensal[];
  onUpdateIndicadores: (mes: string, indicadores: Partial<IndicadorMensal>) => void;
}

const mesesDoAno = [
  "Jan 2026", "Fev 2026", "Mar 2026", "Abr 2026", 
  "Mai 2026", "Jun 2026", "Jul 2026", "Ago 2026",
  "Set 2026", "Out 2026", "Nov 2026", "Dez 2026"
];

export function IndicadoresModal({ indicadoresMensais, onUpdateIndicadores }: IndicadoresModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedMes, setSelectedMes] = useState(mesesDoAno[new Date().getMonth()]);
  const [faturamento, setFaturamento] = useState("");
  const [nps, setNps] = useState("");
  const [clientes, setClientes] = useState("");

  const handleOpen = (open: boolean) => {
    setIsOpen(open);
    if (open) {
      // Pre-fill with existing data if available
      const existing = indicadoresMensais.find(i => i.mes === selectedMes);
      if (existing) {
        setFaturamento(existing.faturamento.toString());
        setNps(existing.nps.toString());
        setClientes(existing.clientes.toString());
      } else {
        setFaturamento("");
        setNps("");
        setClientes("");
      }
    }
  };

  const handleMesChange = (mes: string) => {
    setSelectedMes(mes);
    const existing = indicadoresMensais.find(i => i.mes === mes);
    if (existing) {
      setFaturamento(existing.faturamento.toString());
      setNps(existing.nps.toString());
      setClientes(existing.clientes.toString());
    } else {
      setFaturamento("");
      setNps("");
      setClientes("");
    }
  };

  const handleSave = () => {
    onUpdateIndicadores(selectedMes, {
      faturamento: parseFloat(faturamento) || 0,
      nps: parseFloat(nps) || 0,
      clientes: parseInt(clientes) || 0,
    });
    setIsOpen(false);
  };

  // Calculate summary
  const latestIndicadores = indicadoresMensais[indicadoresMensais.length - 1];
  const firstIndicadores = indicadoresMensais[0];
  
  const faturamentoGrowth = latestIndicadores && firstIndicadores
    ? ((latestIndicadores.faturamento - firstIndicadores.faturamento) / firstIndicadores.faturamento * 100).toFixed(1)
    : null;

  return (
    <Dialog open={isOpen} onOpenChange={handleOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2">
          <TrendingUp className="w-4 h-4" />
          Informar Indicadores
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Atualizar Indicadores Mensais</DialogTitle>
          <DialogDescription>
            Informe os valores dos seus indicadores para acompanhar a evolução.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Mês selector */}
          <div className="space-y-2">
            <Label>Mês de referência</Label>
            <Select value={selectedMes} onValueChange={handleMesChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {mesesDoAno.map((mes) => (
                  <SelectItem key={mes} value={mes}>
                    {mes}
                    {indicadoresMensais.find(i => i.mes === mes) && " ✓"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Faturamento */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-pilar-receita" />
              Faturamento Mensal (R$)
            </Label>
            <Input 
              type="number"
              placeholder="Ex: 85000"
              value={faturamento}
              onChange={(e) => setFaturamento(e.target.value)}
            />
          </div>

          {/* NPS */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-pilar-pessoas" />
              NPS (0-100)
            </Label>
            <Input 
              type="number"
              placeholder="Ex: 55"
              value={nps}
              onChange={(e) => setNps(e.target.value)}
              min={0}
              max={100}
            />
          </div>

          {/* Clientes */}
          <div className="space-y-2">
            <Label className="flex items-center gap-2">
              <Users className="w-4 h-4 text-pilar-marketing" />
              Número de Clientes Ativos
            </Label>
            <Input 
              type="number"
              placeholder="Ex: 38"
              value={clientes}
              onChange={(e) => setClientes(e.target.value)}
            />
          </div>

          {/* Summary */}
          {faturamentoGrowth && (
            <div className="p-3 rounded-lg bg-muted/50 text-sm">
              <p className="text-muted-foreground">
                📈 Crescimento acumulado: <span className="font-semibold text-status-completed">+{faturamentoGrowth}%</span>
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave}>
            Salvar Indicadores
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
