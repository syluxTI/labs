import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  FileText,
  ArrowRight,
  AlertCircle,
  Info,
  Settings,
  Shield,
  Users,
  Wallet,
  ShoppingCart,
  Megaphone
} from "lucide-react";

interface BlockIntroProps {
  blockSlug: string;
  blockName: string;
  blockDescription: string | null;
  blockIndex: number;
  totalBlocks: number;
  totalQuestions: number;
  estimatedMinutes?: number;
  onStart: () => void;
}

// Textos de introdução específicos por pilar
const VANGUARD_COR = "from-[#93000E] to-[#b8001a]";

const pilarIntros: Record<string, {
  subtitulo: string;
  descricao: string;
  instrucoes: string;
  icon: typeof Settings;
}> = {
  processos: {
    subtitulo: "Estrutura Operacional & Escalabilidade do Negócio",
    descricao: "Este insight 360° avalia o nível de estrutura operacional do negócio: como o trabalho flui, onde há dependência de pessoas, falhas, retrabalho e riscos de colapso com o crescimento.",
    instrucoes: "Ele revela se a empresa cresce sustentada por processos ou por esforço humano, mostrando se o aumento de clientes trará mais lucro ou mais caos. As perguntas a seguir avaliam o nível de clareza, organização, controle e sustentabilidade da operação.",
    icon: Settings,
  },
  compliance: {
    subtitulo: "Governança, Riscos e Conformidade Legal",
    descricao: "Este insight 360° avalia o nível de maturidade da empresa em relação à gestão de riscos, conformidade legal, tributária e trabalhista, além de governança corporativa.",
    instrucoes: "As perguntas mapeiam aspectos críticos de compliance que podem representar riscos financeiros, jurídicos e reputacionais para o negócio.",
    icon: Shield,
  },
  pessoas: {
    subtitulo: "Cultura, Engajamento e Desenvolvimento Humano",
    descricao: "Este insight 360° avalia como a empresa estrutura, desenvolve e retém seu capital humano. Analisa cultura organizacional, liderança, clima, performance e capacitação.",
    instrucoes: "As perguntas revelam se o crescimento da empresa está sendo sustentado por uma equipe engajada e competente, ou se há fragilidades que podem limitar a escala.",
    icon: Users,
  },
  financeiro: {
    subtitulo: "Saúde Financeira e Governança Econômica",
    descricao: "Este insight 360° avalia a maturidade da gestão financeira: fluxo de caixa, planejamento orçamentário, controle de custos, margens e indicadores financeiros.",
    instrucoes: "As perguntas mapeiam a capacidade da empresa de tomar decisões baseadas em dados financeiros confiáveis e de sustentar crescimento com saúde econômica.",
    icon: Wallet,
  },
  vendas: {
    subtitulo: "Performance Comercial e Geração de Receita",
    descricao: "Este insight 360° avalia a estrutura comercial da empresa: processo de vendas, funil, conversão, ticket médio, recorrência e capacidade de escalar receita.",
    instrucoes: "As perguntas revelam se a operação comercial está estruturada para crescer ou se depende de esforço individual e improviso.",
    icon: ShoppingCart,
  },
  marketing: {
    subtitulo: "Posicionamento, Geração de Demanda e Marca",
    descricao: "Este insight 360° avalia a maturidade do marketing: estratégia, posicionamento, canais de aquisição, jornada do cliente e mensuração de resultados.",
    instrucoes: "As perguntas mapeiam se a empresa tem capacidade de atrair, nutrir e converter leads de forma previsível e escalável.",
    icon: Megaphone,
  },
};

const escalaItems = [
  { valor: 1, label: "Não executo", desc: "Essa prática não faz parte da rotina do negócio." },
  { valor: 2, label: "Executo, mas é falho", desc: "Existe uma tentativa, mas sem consistência ou resultado." },
  { valor: 3, label: "Funciona parcialmente", desc: "Funciona em parte, mas ainda de forma inconsistente ou informal." },
  { valor: 4, label: "Funciona bem", desc: "Já está estruturado e funciona na maior parte do tempo." },
  { valor: 5, label: "Executo em alta performance", desc: "Está claro, documentado e funciona com consistência e resultado." },
];

export function BlockIntro({ 
  blockSlug, 
  blockName, 
  blockDescription,
  blockIndex, 
  totalBlocks, 
  totalQuestions,
  estimatedMinutes = 15,
  onStart 
}: BlockIntroProps) {
  const intro = pilarIntros[blockSlug] || {
    subtitulo: blockDescription || "Insight 360° Empresarial",
    descricao: "Este insight 360° avalia aspectos importantes do seu negócio.",
    instrucoes: "Responda com base na realidade atual da sua empresa.",
    icon: FileText,
  };

  const IconComponent = intro.icon;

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
            VANGUARD_COR
          )}
        >
          <IconComponent className="w-10 h-10 text-white" />
        </motion.div>
        
        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-3xl font-bold"
        >
          {blockName}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="text-lg text-[#93000E]/80 font-medium"
        >
          {intro.subtitulo}
        </motion.p>
        
        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-muted-foreground max-w-xl mx-auto"
        >
          {intro.descricao}
        </motion.p>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="flex items-center justify-center gap-4"
        >
          <Badge variant="outline" className="gap-1.5">
            <FileText className="w-3 h-3" />
            {totalQuestions} perguntas
          </Badge>
          <Badge variant="outline" className="gap-1.5">
            Pilar {blockIndex + 1} de {totalBlocks}
          </Badge>
        </motion.div>
      </div>

      {/* Instruções */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <Card className="border-[#93000E] bg-card">
          <CardContent className="pt-6">
            <div className="flex gap-4">
              <div className="w-10 h-10 rounded-full bg-[#93000E] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5 text-white" />
              </div>
              <div className="space-y-3">
                <h3 className="font-semibold text-foreground">Antes de começar</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {intro.instrucoes}
                </p>
                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#93000E] border border-[#93000E]">
                  <AlertCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <p className="text-xs text-white">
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
            Responda com honestidade. Este insight 360° não mede intenção, mede estrutura.
          </p>
        </div>
      </motion.div>

      {/* CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2 }}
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
