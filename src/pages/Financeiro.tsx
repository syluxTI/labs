import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { Navigate } from "react-router-dom";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  TrendingUp, 
  TrendingDown,
  DollarSign,
  Calendar,
  Check,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  FileText
} from "lucide-react";

// Mock data - histórico de faturamento
const historicoFaturamento = [
  { mes: "Jan/25", valor: 285000, status: "validado", variacao: null },
  { mes: "Dez/24", valor: 320000, status: "validado", variacao: 12.3 },
  { mes: "Nov/24", valor: 285000, status: "validado", variacao: -5.0 },
  { mes: "Out/24", valor: 300000, status: "validado", variacao: 7.1 },
  { mes: "Set/24", valor: 280000, status: "validado", variacao: 3.7 },
  { mes: "Ago/24", valor: 270000, status: "validado", variacao: 8.0 },
  { mes: "Jul/24", valor: 250000, status: "validado", variacao: 4.2 },
  { mes: "Jun/24", valor: 240000, status: "validado", variacao: 0 },
];

// Mock data - status do contrato
const statusContrato = {
  plano: "Consultoria Premium",
  valor: 2500,
  vencimento: 10,
  status: "em_dia",
  proximaCobranca: "10/02/2025",
  mesesRestantes: 10,
};

const Financeiro = () => {
  const { state } = useClient();
  const [novoFaturamento, setNovoFaturamento] = useState("");
  const [enviando, setEnviando] = useState(false);

  const diagnosticoCompleto = Object.values(state.diagnosticoProgress).every(p => p === 100);
  if (!diagnosticoCompleto) {
    return <ModuloLockScreen />;
  }

  // Calcular métricas
  const faturamentoAtual = historicoFaturamento[0].valor;
  const faturamentoInicial = historicoFaturamento[historicoFaturamento.length - 1].valor;
  const crescimentoTotal = ((faturamentoAtual - faturamentoInicial) / faturamentoInicial * 100).toFixed(1);
  const mediaFaturamento = Math.round(
    historicoFaturamento.reduce((a, b) => a + b.valor, 0) / historicoFaturamento.length
  );

  const handleEnviarFaturamento = () => {
    setEnviando(true);
    setTimeout(() => {
      setEnviando(false);
      setNovoFaturamento("");
    }, 1500);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 0,
    }).format(value);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Monitoramento Financeiro</h1>
        <p className="text-muted-foreground mt-1">
          Acompanhe seu faturamento mensal e o status do seu contrato.
        </p>
      </div>

      {/* Métricas Principais */}
      <div className="grid md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Faturamento Atual</p>
                <p className="text-2xl font-semibold mt-1">{formatCurrency(faturamentoAtual)}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Crescimento Total</p>
                <p className="text-2xl font-semibold mt-1 text-emerald-500">+{crescimentoTotal}%</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Média Mensal</p>
                <p className="text-2xl font-semibold mt-1">{formatCurrency(mediaFaturamento)}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <ArrowUpRight className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Meses Registrados</p>
                <p className="text-2xl font-semibold mt-1">{historicoFaturamento.length}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <Calendar className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Informar Faturamento */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-medium">Informar Faturamento do Mês</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-500 mt-0.5" />
                <div>
                  <p className="text-sm font-medium">Faturamento de Fevereiro/2025 pendente</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Informe seu faturamento até o dia 5 de cada mês para manter seu acompanhamento atualizado.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label className="text-sm text-muted-foreground mb-2 block">
                  Faturamento bruto do mês (R$)
                </label>
                <Input
                  type="number"
                  placeholder="Ex: 350000"
                  value={novoFaturamento}
                  onChange={(e) => setNovoFaturamento(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <Button 
                  onClick={handleEnviarFaturamento}
                  disabled={!novoFaturamento || enviando}
                >
                  {enviando ? "Enviando..." : "Enviar"}
                </Button>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Os dados serão validados pelo time financeiro. Você receberá uma notificação quando forem aprovados.
            </p>
          </CardContent>
        </Card>

        {/* Status do Contrato */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-medium">Seu Contrato</CardTitle>
              <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600">
                Em dia
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Plano</span>
                <span className="font-medium">{statusContrato.plano}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Mensalidade</span>
                <span className="font-medium">{formatCurrency(statusContrato.valor)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Próxima cobrança</span>
                <span className="font-medium">{statusContrato.proximaCobranca}</span>
              </div>
            </div>

            <div className="pt-3 border-t">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-muted-foreground">Progresso do contrato</span>
                <span className="font-medium">{12 - statusContrato.mesesRestantes}/12 meses</span>
              </div>
              <Progress value={(12 - statusContrato.mesesRestantes) / 12 * 100} className="h-2" />
            </div>

            <Button variant="outline" className="w-full" size="sm">
              <FileText className="w-4 h-4 mr-2" />
              Ver Contrato
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Histórico de Faturamento */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium">Histórico de Faturamento</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {historicoFaturamento.map((item, index) => (
              <div 
                key={item.mes}
                className="flex items-center justify-between p-3 rounded-lg hover:bg-secondary/50 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                    <Calendar className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="font-medium text-sm">{item.mes}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.status === "validado" ? (
                        <span className="flex items-center gap-1 text-emerald-500">
                          <Check className="w-3 h-3" /> Validado
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-amber-500">
                          <Clock className="w-3 h-3" /> Pendente
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  {item.variacao !== null && (
                    <div className={`flex items-center gap-1 text-sm ${
                      item.variacao > 0 ? "text-emerald-500" : item.variacao < 0 ? "text-red-500" : "text-muted-foreground"
                    }`}>
                      {item.variacao > 0 ? (
                        <TrendingUp className="w-4 h-4" />
                      ) : item.variacao < 0 ? (
                        <TrendingDown className="w-4 h-4" />
                      ) : null}
                      {item.variacao > 0 ? "+" : ""}{item.variacao}%
                    </div>
                  )}
                  <p className="font-semibold text-sm w-28 text-right">
                    {formatCurrency(item.valor)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Financeiro;
