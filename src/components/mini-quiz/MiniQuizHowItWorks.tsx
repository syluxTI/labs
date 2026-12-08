import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle, ArrowRight, Info } from "lucide-react";

const escalaItems = [
  { valor: 1, label: "Não executo", desc: "Essa prática não faz parte da rotina do negócio." },
  { valor: 2, label: "Executo, mas é falho", desc: "Existe uma tentativa, mas sem consistência ou resultado." },
  { valor: 3, label: "Funciona parcialmente", desc: "Funciona em parte, mas ainda de forma inconsistente ou informal." },
  { valor: 4, label: "Funciona bem", desc: "Já está estruturado e funciona na maior parte do tempo." },
  { valor: 5, label: "Executo em alta performance", desc: "Está claro, documentado e funciona com consistência e resultado." },
];

interface MiniQuizHowItWorksProps {
  onContinue: () => void;
}

export function MiniQuizHowItWorks({ onContinue }: MiniQuizHowItWorksProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto px-4 py-8 space-y-8"
    >
      {/* Header */}
      <div className="text-center space-y-3">
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-3xl font-bold"
        >
          Como funciona
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="text-muted-foreground max-w-xl mx-auto"
        >
          Antes de começar, entenda como o diagnóstico funciona e a escala que você vai usar para responder.
        </motion.p>
      </div>

      {/* Como funciona card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card className="border-[#93000E] bg-white">
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="w-10 h-10 rounded-full bg-[#93000E] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5 text-white" />
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold text-[#1a1a1a]">Como funciona</h3>
                <p className="text-sm text-[#686868] leading-relaxed">
                  Você vai responder 10 perguntas por pilar usando uma escala
                  de 1 a 5. Ao final, você receberá um diagnóstico rápido da
                  maturidade da sua empresa.
                </p>
                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#93000E] border border-[#93000E]">
                  <AlertCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <p className="text-xs text-white">
                    <strong>Não existe resposta "certa" ou "errada".</strong>{" "}
                    O objetivo é revelar com precisão o momento atual do seu
                    negócio.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Scale explanation */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="space-y-4"
      >
        <h3 className="font-semibold text-center">Escala de Avaliação</h3>
        <p className="text-sm text-muted-foreground text-center">
          Use a escala abaixo para cada afirmação, com base na{" "}
          <strong>realidade atual</strong> do seu negócio:
        </p>
        <div className="grid gap-2">
          {escalaItems.map((item, index) => (
            <motion.div
              key={item.valor}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5 + index * 0.08 }}
              className="flex items-start gap-3 p-3 rounded-lg bg-card border border-border hover:border-primary/30 transition-colors"
            >
              <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-sm font-bold bg-[#93000E] text-white">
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
            Responda com honestidade. Este insight 360° mede estrutura, não intenção.
          </p>
        </div>
      </motion.div>

      {/* CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.0 }}
        className="text-center pt-4"
      >
        <Button
          size="lg"
          onClick={onContinue}
          className="gap-2 text-lg px-8 py-6 bg-[#93000E] hover:bg-[#7a000b] text-white"
        >
          Entendi, começar avaliação
          <ArrowRight className="w-5 h-5" />
        </Button>
      </motion.div>
    </motion.div>
  );
}
