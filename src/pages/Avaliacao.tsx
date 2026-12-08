import { useState } from "react";
import { useClient } from "@/contexts/ClientContext";
import { Navigate } from "react-router-dom";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { 
  Trophy,
  TrendingUp,
  Target,
  BookOpen,
  CheckCircle2,
  Calendar,
  DollarSign,
  Star,
  ArrowUp,
  AlertCircle
} from "lucide-react";

const Avaliacao = () => {
  const { state } = useClient();

  // Check if diagnostic is complete
  const diagnosticoCompleto = Object.values(state.diagnosticoProgress).every(p => p === 100);
  
  if (!diagnosticoCompleto) {
    return <ModuloLockScreen />;
  }

  // Mock data for evaluation
  const faturamentoInicial = 150000;
  const faturamentoAtual = 195000;
  const crescimentoPercentual = ((faturamentoAtual - faturamentoInicial) / faturamentoInicial * 100).toFixed(1);
  
  const criteriosPremio = {
    conteudos: { valor: 65, meta: 80, atingido: false },
    faturamento: { valor: true, atingido: true },
    pagamentos: { valor: true, atingido: true },
  };

  const elegivel = Object.values(criteriosPremio).every(c => c.atingido);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Avaliação Anual</h1>
          <p className="text-muted-foreground mt-1">
            Acompanhe seus resultados e elegibilidade ao prêmio.
          </p>
        </div>
        <Badge variant="secondary" className="gap-1">
          <Calendar className="w-3 h-3" />
          Ciclo 2026
        </Badge>
      </div>

      {/* Main Stats */}
      <div className="grid md:grid-cols-3 gap-3">
        <Card className="border-emerald-500/20">
          <CardContent className="py-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Crescimento</p>
                <p className="text-3xl font-semibold text-emerald-500">+{crescimentoPercentual}%</p>
                <p className="text-xs text-muted-foreground mt-1">no faturamento</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <ArrowUp className="w-5 h-5 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Faturamento Atual</p>
                <p className="text-3xl font-semibold">R$ {(faturamentoAtual / 1000).toFixed(0)}k</p>
                <p className="text-xs text-muted-foreground mt-1">mensal</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">Conteúdos Assistidos</p>
                <p className="text-3xl font-semibold">{criteriosPremio.conteudos.valor}%</p>
                <p className="text-xs text-muted-foreground mt-1">de {criteriosPremio.conteudos.meta}% necessário</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-secondary flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-muted-foreground" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Faturamento Evolution */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-muted-foreground" />
            Evolução do Faturamento
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Jan 2026 (Inicial)</span>
              <span className="font-medium">R$ {faturamentoInicial.toLocaleString('pt-BR')}</span>
            </div>
            <div className="h-3 bg-secondary rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-primary to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${(faturamentoAtual / (faturamentoInicial * 1.5)) * 100}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Atual</span>
              <span className="font-medium text-emerald-500">R$ {faturamentoAtual.toLocaleString('pt-BR')}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Prize Eligibility */}
      <Card className={elegivel ? "border-amber-500/30" : ""}>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Trophy className={`w-4 h-4 ${elegivel ? "text-amber-500" : "text-muted-foreground"}`} />
              Elegibilidade ao Prêmio Anual
            </CardTitle>
            {elegivel ? (
              <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/30 gap-1">
                <Star className="w-3 h-3" />
                Elegível
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1">
                <AlertCircle className="w-3 h-3" />
                Pendente
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Para concorrer ao prêmio de <strong className="text-foreground">Maior Crescimento do Ano</strong>, 
            você precisa cumprir todos os critérios abaixo:
          </p>
          
          <div className="space-y-3">
            {/* Critério 1: Conteúdos */}
            <div className="flex items-center justify-between p-3 rounded-md bg-secondary/50">
              <div className="flex items-center gap-3">
                {criteriosPremio.conteudos.atingido ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-500" />
                )}
                <div>
                  <p className="text-sm font-medium">Assistir 80% dos conteúdos</p>
                  <p className="text-xs text-muted-foreground">
                    Atual: {criteriosPremio.conteudos.valor}%
                  </p>
                </div>
              </div>
              <Progress 
                value={criteriosPremio.conteudos.valor} 
                className="w-24 h-1.5" 
              />
            </div>

            {/* Critério 2: Faturamento */}
            <div className="flex items-center justify-between p-3 rounded-md bg-secondary/50">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                <div>
                  <p className="text-sm font-medium">Dados financeiros em dia</p>
                  <p className="text-xs text-muted-foreground">
                    Faturamento informado mensalmente
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-emerald-500 border-emerald-500/30">
                OK
              </Badge>
            </div>

            {/* Critério 3: Pagamentos */}
            <div className="flex items-center justify-between p-3 rounded-md bg-secondary/50">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                <div>
                  <p className="text-sm font-medium">Pagamentos em dia</p>
                  <p className="text-xs text-muted-foreground">
                    Sem inadimplência
                  </p>
                </div>
              </div>
              <Badge variant="outline" className="text-emerald-500 border-emerald-500/30">
                OK
              </Badge>
            </div>
          </div>

          {!elegivel && (
            <div className="mt-4 p-3 rounded-md bg-amber-500/10 border border-amber-500/20">
              <p className="text-sm text-amber-500">
                Complete mais <strong>{criteriosPremio.conteudos.meta - criteriosPremio.conteudos.valor}%</strong> dos 
                conteúdos para se tornar elegível ao prêmio.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Objectives Progress */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Target className="w-4 h-4 text-muted-foreground" />
            Progresso dos Objetivos
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span>Estruturar processos operacionais</span>
                <span className="text-muted-foreground">25%</span>
              </div>
              <Progress value={25} className="h-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span>Aumentar receita recorrente</span>
                <span className="text-muted-foreground">30%</span>
              </div>
              <Progress value={30} className="h-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span>Desenvolver liderança interna</span>
                <span className="text-muted-foreground">10%</span>
              </div>
              <Progress value={10} className="h-1.5" />
            </div>
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <span>Melhorar cultura de pessoas</span>
                <span className="text-muted-foreground">0%</span>
              </div>
              <Progress value={0} className="h-1.5" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card className="border-dashed">
        <CardContent className="py-4">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center shrink-0">
              <Star className="w-4 h-4 text-muted-foreground" />
            </div>
            <div>
              <p className="text-sm font-medium mb-1">Sobre o Prêmio Anual</p>
              <p className="text-xs text-muted-foreground">
                O cliente com maior crescimento percentual de faturamento, que cumprir todos os critérios, 
                receberá um prêmio especial ao final do ciclo. O vencedor será anunciado no evento de 
                encerramento em Dezembro.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Avaliacao;
