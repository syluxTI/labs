import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ShieldCheck, ArrowRight, Layers, BarChart3, Target } from "lucide-react";
import { motion } from "framer-motion";
import { CLASSIFICATION_COLORS } from "@/lib/brand-audit-scoring";

interface BrandAuditIntroProps {
  onStart: () => void;
}

const DIMENSIONS_PREVIEW = [
  { name: "Estratégia Base", weight: "25%", desc: "Propósito, missão, valores, público-alvo, posicionamento" },
  { name: "História da Marca", weight: "15%", desc: "Narrativa, pilares de mensagem, personalidade, slogan" },
  { name: "Identidade Verbal", weight: "15%", desc: "Tom de voz, regras de linguagem, naming, consistência" },
  { name: "Experiência", weight: "20%", desc: "Princípios de CX, jornada, atendimento, cultura interna" },
  { name: "Identidade Visual", weight: "15%", desc: "Sistema visual, layout, imagética, acessibilidade" },
  { name: "Aplicações & Governança", weight: "10%", desc: "Aplicações-chave, templates, governança de marca" },
];

const OUTCOMES = [
  { label: "Rebranding", color: CLASSIFICATION_COLORS.REBRANDING, desc: "Reconstrução fundamental da marca" },
  { label: "Brand Update", color: CLASSIFICATION_COLORS.BRAND_UPDATE, desc: "Atualização parcial estratégica/visual" },
  { label: "Manter & Otimizar", color: CLASSIFICATION_COLORS.OK, desc: "Marca sólida — foco em refinamento" },
];

export function BrandAuditIntro({ onStart }: BrandAuditIntroProps) {
  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Hero */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-4"
      >
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-8 h-8 text-primary" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Auditoria de Marca</h1>
        <p className="text-muted-foreground max-w-lg mx-auto leading-relaxed">
          Uma avaliação completa da saúde e consistência da sua marca, organizada de forma
          lógica e metodológica para coletar todas as informações necessárias para uma decisão estratégica.
        </p>
      </motion.div>

      {/* How it works */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card>
          <CardContent className="py-6 space-y-4">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              <h2 className="font-semibold">Como funciona</h2>
            </div>
            <div className="grid gap-3">
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">1</span>
                <p className="text-sm text-muted-foreground">Envie o logo da sua marca (opcional) para uma análise visual técnica pela IA.</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">2</span>
                <p className="text-sm text-muted-foreground">Coletamos informações sobre seu segmento e produto/serviço principal.</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">3</span>
                <p className="text-sm text-muted-foreground">Avaliamos <strong>125 indicadores</strong> em <strong>25 critérios</strong> — um por vez, de forma progressiva.</p>
              </div>
              <div className="flex items-start gap-3">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">4</span>
                <p className="text-sm text-muted-foreground">Nossa IA gera um relatório personalizado com análise, recomendações e plano de ação.</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* 6 Dimensions */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <Card>
          <CardContent className="py-6 space-y-4">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-primary" />
              <h2 className="font-semibold">6 Dimensões Avaliadas</h2>
            </div>
            <div className="grid gap-2">
              {DIMENSIONS_PREVIEW.map((dim, i) => (
                <div key={i} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                  <span className="flex-shrink-0 w-10 text-xs font-semibold text-primary tabular-nums">{dim.weight}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{dim.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{dim.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Scoring */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <Card>
          <CardContent className="py-6 space-y-4">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-primary" />
              <h2 className="font-semibold">Três Conclusões Possíveis</h2>
            </div>
            <div className="grid gap-3">
              {OUTCOMES.map((outcome) => (
                <div key={outcome.label} className="flex items-center gap-3 p-3 rounded-lg border" style={{ borderColor: `${outcome.color}30`, backgroundColor: `${outcome.color}08` }}>
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: outcome.color }} />
                  <div>
                    <p className="text-sm font-semibold">{outcome.label}</p>
                    <p className="text-xs text-muted-foreground">{outcome.desc}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Cada indicador é pontuado como: <strong>Inexistente</strong> (0), <strong>Parcial</strong> (1) ou <strong>Consistente</strong> (2).
              A pontuação final determina a recomendação estratégica.
            </p>
          </CardContent>
        </Card>
      </motion.div>

      {/* CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="flex justify-center pb-8"
      >
        <Button size="lg" onClick={onStart} className="gap-2 h-12 px-8 text-base shadow-lg shadow-primary/20">
          Iniciar Auditoria
          <ArrowRight className="w-5 h-5" />
        </Button>
      </motion.div>
    </div>
  );
}
