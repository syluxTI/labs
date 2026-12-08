import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  FileText,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Info
} from "lucide-react";
import { Diagnostico, contarPerguntas } from "@/data/diagnosticos";

interface DiagnosticoIntroProps {
  diagnostico: Diagnostico;
  onStart: () => void;
}

const escalaItems = [
  { valor: 1, label: "Não executo", desc: "Essa prática não faz parte da rotina do negócio." },
  { valor: 2, label: "Executo, mas é falho", desc: "Existe uma tentativa, mas sem consistência ou resultado." },
  { valor: 3, label: "Funciona parcialmente", desc: "Funciona em parte, mas ainda de forma inconsistente ou informal." },
  { valor: 4, label: "Funciona bem", desc: "Já está estruturado e funciona na maior parte do tempo." },
  { valor: 5, label: "Executo em alta performance", desc: "Está claro, documentado e funciona com consistência e resultado." },
];

export function DiagnosticoIntro({ diagnostico, onStart }: DiagnosticoIntroProps) {
  const totalPerguntas = contarPerguntas(diagnostico);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto px-4 py-8 space-y-8"
    >
      {/* Header */}
      <div className="text-center space-y-4">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className={cn(
            "w-20 h-20 rounded-2xl mx-auto flex items-center justify-center bg-gradient-to-br",
            diagnostico.cor
          )}
        >
          <FileText className="w-10 h-10 text-white" />
        </motion.div>
        
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-3xl font-bold"
        >
          {diagnostico.titulo}
        </motion.h1>

        {diagnostico.subtitulo && (
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="text-lg text-primary/80 font-medium"
          >
            {diagnostico.subtitulo}
          </motion.p>
        )}
        
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-muted-foreground max-w-xl mx-auto"
        >
          {diagnostico.descricao}
        </motion.p>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="flex items-center justify-center gap-4"
        >
          <Badge variant="outline" className="gap-1.5">
            <FileText className="w-3 h-3" />
            {totalPerguntas} perguntas
          </Badge>
          <Badge variant="outline" className="gap-1.5">
            {diagnostico.blocos.length} blocos
          </Badge>
        </motion.div>
      </div>

      {/* Instruções */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="border-primary/20 bg-primary/5">
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <Info className="w-5 h-5 text-primary" />
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold">Antes de começar</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {diagnostico.instrucoes}
                </p>
                <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-200">
                    <strong>Não existe resposta "certa" ou "errada".</strong> O objetivo é revelar com precisão o momento atual do seu negócio, para que decisões estratégicas possam ser tomadas com base em realidade e não em percepção.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Escala de Avaliação */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="space-y-4"
      >
        <h3 className="font-semibold text-center">Escala de Avaliação</h3>
        <p className="text-sm text-muted-foreground text-center">
          Use a escala abaixo para responder cada afirmação de acordo com a <strong>realidade atual</strong> do seu negócio:
        </p>
        
        <div className="grid gap-2">
          {escalaItems.map((item, index) => (
            <motion.div
              key={item.valor}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 + index * 0.1 }}
              className="flex items-start gap-3 p-3 rounded-lg bg-card border border-border hover:border-primary/30 transition-colors"
            >
              <div className={cn(
                "w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-sm font-bold",
                item.valor <= 2 && "bg-[#93000E]/15 text-[#93000E]",
                item.valor === 3 && "bg-[#686868]/15 text-muted-foreground",
                item.valor >= 4 && "bg-[#686868]/15 text-muted-foreground"
              )}>
                {item.valor}
              </div>
              <div>
                <p className="font-medium text-sm">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="text-center pt-2">
          <p className="text-xs text-muted-foreground italic">
            Responda com honestidade. Este insight 360° não mede intenção, mede estrutura.
          </p>
        </div>
      </motion.div>

      {/* Blocos */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2 }}
        className="space-y-3"
      >
        <h3 className="font-semibold text-center">Blocos do Insight 360°</h3>
        <div className="grid sm:grid-cols-2 gap-2">
          {diagnostico.blocos.map((bloco, index) => (
            <div
              key={bloco.id}
              className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border border-border"
            >
              <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-medium text-primary">
                {index + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{bloco.titulo}</p>
                <p className="text-xs text-muted-foreground">
                  {bloco.perguntas.length} perguntas
                </p>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.4 }}
        className="text-center pt-4"
      >
        <Button
          size="lg"
          onClick={onStart}
          className="gap-2 text-lg px-8 py-6 bg-[#93000E] hover:bg-[#7a000b] text-white"
        >
          Iniciar Insight 360°
          <ArrowRight className="w-5 h-5" />
        </Button>
        <p className="text-xs text-muted-foreground mt-3">
          Você pode pausar e continuar depois. Seu progresso será salvo.
        </p>
      </motion.div>
    </motion.div>
  );
}
