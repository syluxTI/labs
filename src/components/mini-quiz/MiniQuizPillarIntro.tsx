import { useState } from "react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { isValidCNPJ } from "@/lib/br-cnpj";
import {
  FileText,
  ArrowRight,
  Users,
  DollarSign,
  TrendingUp,
  Settings,
  Megaphone,
} from "lucide-react";
import type { MiniQuizPilar } from "@/data/mini-quiz-perguntas";
import type { LeadData } from "@/hooks/useMiniQuiz";

const HEADER_GRADIENT = "from-[#93000E] to-[#b8001a]";

const pilarIcons: Record<string, typeof Settings> = {
  pessoas: Users,
  financeiro: DollarSign,
  vendas: TrendingUp,
  processos: Settings,
  marketing: Megaphone,
};

const pilarDescriptions: Record<string, { subtitulo: string; descricao: string }> = {
  pessoas: {
    subtitulo: "Cultura, Engajamento e Desenvolvimento Humano",
    descricao:
      "Avalia como a empresa estrutura, desenvolve e retém seu capital humano — cultura, liderança, clima e capacitação.",
  },
  financeiro: {
    subtitulo: "Saúde Financeira e Governança Econômica",
    descricao:
      "Avalia a maturidade da gestão financeira: fluxo de caixa, planejamento, controle de custos e margens.",
  },
  vendas: {
    subtitulo: "Performance Comercial e Geração de Receita",
    descricao:
      "Avalia a estrutura comercial: funil de vendas, conversão, pós-venda e capacidade de escalar receita.",
  },
  processos: {
    subtitulo: "Estrutura Operacional e Escalabilidade",
    descricao:
      "Avalia como o trabalho flui, onde há dependência de pessoas, falhas, retrabalho e riscos com o crescimento.",
  },
  marketing: {
    subtitulo: "Posicionamento, Geração de Demanda e Marca",
    descricao:
      "Avalia estratégia, posicionamento, canais de aquisição e a capacidade de gerar leads de forma previsível.",
  },
};

interface MiniQuizPillarIntroProps {
  pilar: MiniQuizPilar;
  pillarIndex: number;
  totalPillars: number;
  lead: LeadData | null;
  onUpdateLead: (partial: Partial<LeadData>) => void;
  onStart: () => void;
}

export function MiniQuizPillarIntro({
  pilar,
  pillarIndex,
  totalPillars,
  lead,
  onUpdateLead,
  onStart,
}: MiniQuizPillarIntroProps) {
  const IconComponent = pilarIcons[pilar.id] || FileText;
  const desc = pilarDescriptions[pilar.id] || {
    subtitulo: pilar.descricao,
    descricao: "",
  };
  const isFirst = pillarIndex === 0;

  // Pillar-specific form fields
  // Format helpers
  const formatCurrency = (value: string) => {
    const digits = value.replace(/\D/g, "");
    if (!digits) return "";
    const num = parseInt(digits, 10);
    return num.toLocaleString("pt-BR");
  };

  const formatCnpj = (value: string) => {
    const digits = value.replace(/\D/g, "").slice(0, 14);
    return digits
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  };

  const [localFields, setLocalFields] = useState({
    // Pessoas
    numeroFuncionarios: lead?.numeroFuncionarios || "",
    // Financeiro
    segmento: lead?.segmento || "",
    faturamento: lead?.faturamento || "",
    ticketMedio: lead?.ticketMedio || "",
    cnpj: lead?.cnpj || "",
    // Vendas
    possuiCrm: lead?.possuiCrm || "",
    utilizaIa: lead?.utilizaIa || "",
    quantosVendedores: lead?.quantosVendedores || "",
    // Processos
    gestorProjetos: lead?.gestorProjetos || "",
    areaGovernanca: lead?.areaGovernanca || "",
    areaSucessoCliente: lead?.areaSucessoCliente || "",
    // Marketing
    trafegoPago: lead?.trafegoPago || "",
    melhorCanalAquisicao: lead?.melhorCanalAquisicao || "",
    diferencialEmpresa: lead?.diferencialEmpresa || "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // All pillars have fields now
  const hasPillarFields = true;

  // Pillar-specific intro messages
  const pillarMessages: Record<string, string> = {
    vendas: "Antes de avançar para o pilar vendas, preencha os campos abaixo para que possamos gerar o seu Mapa de Aceleração, construído sob medida para a realidade da sua empresa.",
    pessoas: "Antes de avançar para o pilar gestão de pessoas, preencha os campos abaixo para que possamos gerar o seu Mapa de Aceleração, construído sob medida para a realidade da sua empresa.",
    processos: "Antes de avançar para o pilar processos, preencha os campos abaixo para que possamos gerar o seu Mapa de Aceleração, construído sob medida para a realidade da sua empresa.",
    financeiro: "Antes de avançar para o pilar financeiro, preencha os campos abaixo para que possamos gerar o seu Mapa de Aceleração, construído sob medida para a realidade da sua empresa.",
    marketing: "Antes de avançar para o pilar marketing, preencha os campos abaixo para que possamos gerar o seu Mapa de Aceleração, construído sob medida para a realidade da sua empresa.",
  };

  const validateAndStart = () => {
    const newErrors: Record<string, string> = {};

    if (pilar.id === "pessoas") {
      if (!localFields.numeroFuncionarios.trim())
        newErrors.numeroFuncionarios = "Número de funcionários é obrigatório";
    }
    if (pilar.id === "financeiro") {
      if (!localFields.segmento.trim()) newErrors.segmento = "Segmento é obrigatório";
      if (!localFields.faturamento.trim()) newErrors.faturamento = "Faturamento é obrigatório";
      if (!localFields.ticketMedio.trim()) newErrors.ticketMedio = "Ticket médio é obrigatório";
      if (!localFields.cnpj.trim()) newErrors.cnpj = "CNPJ é obrigatório";
      else if (!isValidCNPJ(localFields.cnpj)) newErrors.cnpj = "CNPJ incompleto";
    }
    if (pilar.id === "vendas") {
      if (!localFields.possuiCrm) newErrors.possuiCrm = "Selecione uma opção";
      if (!localFields.utilizaIa) newErrors.utilizaIa = "Selecione uma opção";
      if (!localFields.quantosVendedores.trim()) newErrors.quantosVendedores = "Informe o número de vendedores";
    }
    if (pilar.id === "processos") {
      if (!localFields.gestorProjetos) newErrors.gestorProjetos = "Selecione uma opção";
      if (!localFields.areaGovernanca) newErrors.areaGovernanca = "Selecione uma opção";
      if (!localFields.areaSucessoCliente) newErrors.areaSucessoCliente = "Selecione uma opção";
    }
    if (pilar.id === "marketing") {
      if (!localFields.trafegoPago) newErrors.trafegoPago = "Selecione uma opção";
      if (!localFields.melhorCanalAquisicao.trim())
        newErrors.melhorCanalAquisicao = "Informe seu melhor canal de aquisição";
      if (!localFields.diferencialEmpresa.trim())
        newErrors.diferencialEmpresa = "Informe o diferencial da sua empresa";
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    if (pilar.id === "pessoas") {
      onUpdateLead({ numeroFuncionarios: localFields.numeroFuncionarios.trim() });
    } else if (pilar.id === "financeiro") {
      onUpdateLead({
        segmento: localFields.segmento.trim(),
        faturamento: localFields.faturamento.trim(),
        ticketMedio: localFields.ticketMedio.trim(),
        cnpj: localFields.cnpj.trim(),
      });
    } else if (pilar.id === "vendas") {
      onUpdateLead({
        possuiCrm: localFields.possuiCrm,
        utilizaIa: localFields.utilizaIa,
        quantosVendedores: localFields.quantosVendedores.trim(),
      });
    } else if (pilar.id === "processos") {
      onUpdateLead({
        gestorProjetos: localFields.gestorProjetos,
        areaGovernanca: localFields.areaGovernanca,
        areaSucessoCliente: localFields.areaSucessoCliente,
      });
    } else if (pilar.id === "marketing") {
      onUpdateLead({
        trafegoPago: localFields.trafegoPago,
        melhorCanalAquisicao: localFields.melhorCanalAquisicao.trim(),
        diferencialEmpresa: localFields.diferencialEmpresa.trim(),
      });
    }

    onStart();
  };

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
            HEADER_GRADIENT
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
          {pilar.nome}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="text-lg text-[#93000E] font-medium"
        >
          {desc.subtitulo}
        </motion.p>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-muted-foreground max-w-xl mx-auto"
        >
          {desc.descricao}
        </motion.p>

      </div>

      {/* Pillar-specific fields */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="max-w-md mx-auto space-y-4"
      >
        <p className="text-sm text-muted-foreground text-center leading-relaxed">
          {pillarMessages[pilar.id]}
        </p>

        {/* Sim/Não toggle helper */}
        {(() => {
          const SimNao = ({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) => (
            <div>
              <p className="text-sm font-medium mb-2">{label}</p>
              <div className="flex gap-2">
                <Button type="button" variant={value === "Sim" ? "default" : "outline"} className={cn("flex-1 h-10", value === "Sim" && "bg-[#93000E] hover:bg-[#7a000b]")} onClick={() => onChange("Sim")}>Sim</Button>
                <Button type="button" variant={value === "Não" ? "default" : "outline"} className={cn("flex-1 h-10", value === "Não" && "bg-[#93000E] hover:bg-[#7a000b]")} onClick={() => onChange("Não")}>Não</Button>
              </div>
              {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
            </div>
          );

          return (<>
            {/* VENDAS */}
            {pilar.id === "vendas" && (<>
              <SimNao label="Possui CRM?" value={localFields.possuiCrm} onChange={(v) => setLocalFields({ ...localFields, possuiCrm: v })} error={errors.possuiCrm} />
              <SimNao label="Utiliza IA para vender mais?" value={localFields.utilizaIa} onChange={(v) => setLocalFields({ ...localFields, utilizaIa: v })} error={errors.utilizaIa} />
              <div>
                <Select value={localFields.quantosVendedores} onValueChange={(value) => setLocalFields({ ...localFields, quantosVendedores: value })}>
                  <SelectTrigger className={cn("h-12 text-base", !localFields.quantosVendedores && "text-muted-foreground", errors.quantosVendedores && "border-red-500")}>
                    <SelectValue placeholder="Possui quantos vendedores?" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Apenas 1">Apenas 1</SelectItem>
                    <SelectItem value="De 2 a 10">De 2 a 10</SelectItem>
                    <SelectItem value="De 10 a 20">De 10 a 20</SelectItem>
                    <SelectItem value="Acima de 20">Acima de 20</SelectItem>
                  </SelectContent>
                </Select>
                {errors.quantosVendedores && <p className="text-red-500 text-xs mt-1">{errors.quantosVendedores}</p>}
              </div>
            </>)}

            {/* PESSOAS */}
            {pilar.id === "pessoas" && (
              <div>
                <Select value={localFields.numeroFuncionarios} onValueChange={(value) => setLocalFields({ ...localFields, numeroFuncionarios: value })}>
                  <SelectTrigger className={cn("h-12 text-base", !localFields.numeroFuncionarios && "text-muted-foreground", errors.numeroFuncionarios && "border-red-500")}>
                    <SelectValue placeholder="Número de funcionários" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Apenas 1">Apenas 1</SelectItem>
                    <SelectItem value="De 2 a 10">De 2 a 10</SelectItem>
                    <SelectItem value="De 10 a 20">De 10 a 20</SelectItem>
                    <SelectItem value="Acima de 20">Acima de 20</SelectItem>
                  </SelectContent>
                </Select>
                {errors.numeroFuncionarios && <p className="text-red-500 text-xs mt-1">{errors.numeroFuncionarios}</p>}
              </div>
            )}

            {/* PROCESSOS */}
            {pilar.id === "processos" && (<>
              <SimNao label="Possui um gestor de projetos?" value={localFields.gestorProjetos} onChange={(v) => setLocalFields({ ...localFields, gestorProjetos: v })} error={errors.gestorProjetos} />
              <SimNao label="Possui área de Governança?" value={localFields.areaGovernanca} onChange={(v) => setLocalFields({ ...localFields, areaGovernanca: v })} error={errors.areaGovernanca} />
              <SimNao label="Possui área de Sucesso do Cliente?" value={localFields.areaSucessoCliente} onChange={(v) => setLocalFields({ ...localFields, areaSucessoCliente: v })} error={errors.areaSucessoCliente} />
            </>)}

            {/* FINANCEIRO */}
            {pilar.id === "financeiro" && (<>
              <div>
                <Input placeholder="Segmento de atuação" value={localFields.segmento} onChange={(e) => setLocalFields({ ...localFields, segmento: e.target.value })} className={cn("h-12 text-base", errors.segmento && "border-red-500")} />
                {errors.segmento && <p className="text-red-500 text-xs mt-1">{errors.segmento}</p>}
              </div>
              <div>
                <Select value={localFields.faturamento} onValueChange={(value) => setLocalFields({ ...localFields, faturamento: value })}>
                  <SelectTrigger className={cn("h-12 text-base", !localFields.faturamento && "text-muted-foreground", errors.faturamento && "border-red-500")}>
                    <SelectValue placeholder="Faturamento médio mensal" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Abaixo de R$ 80 mil">Abaixo de R$ 80 mil</SelectItem>
                    <SelectItem value="Entre R$ 80 mil e R$ 200 mil">Entre R$ 80 mil e R$ 200 mil</SelectItem>
                    <SelectItem value="Entre R$ 200 mil e R$ 500 mil">Entre R$ 200 mil e R$ 500 mil</SelectItem>
                    <SelectItem value="Entre R$ 500 mil e R$ 1 milhão">Entre R$ 500 mil e R$ 1 milhão</SelectItem>
                    <SelectItem value="Acima de R$ 1 milhão">Acima de R$ 1 milhão</SelectItem>
                  </SelectContent>
                </Select>
                {errors.faturamento && <p className="text-red-500 text-xs mt-1">{errors.faturamento}</p>}
              </div>
              <div>
                {/* Prefixo "R$" como item flex (não overlay absoluto): o texto
                    digitado nunca passa por cima dele, sem depender de pl-10
                    vencer o px-3 do <Input>. */}
                <div className={cn("flex h-12 items-center rounded-md border border-input bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2", errors.ticketMedio && "border-red-500")}>
                  <span className="shrink-0 pl-3 pr-2 text-base text-muted-foreground">R$</span>
                  <input placeholder="Ticket médio" inputMode="numeric" value={localFields.ticketMedio} onChange={(e) => setLocalFields({ ...localFields, ticketMedio: formatCurrency(e.target.value) })} className="h-full w-full min-w-0 rounded-md bg-transparent pr-3 text-base placeholder:text-muted-foreground focus:outline-none" />
                </div>
                {errors.ticketMedio && <p className="text-red-500 text-xs mt-1">{errors.ticketMedio}</p>}
              </div>
              <div>
                <Input placeholder="CNPJ" inputMode="numeric" value={localFields.cnpj} onChange={(e) => setLocalFields({ ...localFields, cnpj: formatCnpj(e.target.value) })} className={cn("h-12 text-base", errors.cnpj && "border-red-500")} maxLength={18} />
                {errors.cnpj && <p className="text-red-500 text-xs mt-1">{errors.cnpj}</p>}
              </div>
            </>)}

            {/* MARKETING */}
            {pilar.id === "marketing" && (<>
              <SimNao label="Investe em tráfego pago?" value={localFields.trafegoPago} onChange={(v) => setLocalFields({ ...localFields, trafegoPago: v })} error={errors.trafegoPago} />
              <div>
                <Input placeholder="Qual seu melhor canal de aquisição?" value={localFields.melhorCanalAquisicao} onChange={(e) => setLocalFields({ ...localFields, melhorCanalAquisicao: e.target.value })} className={cn("h-12 text-base", errors.melhorCanalAquisicao && "border-red-500")} />
                {errors.melhorCanalAquisicao && <p className="text-red-500 text-xs mt-1">{errors.melhorCanalAquisicao}</p>}
              </div>
              <div>
                <Input placeholder="O que sua empresa faz que 95% do mercado não faz?" value={localFields.diferencialEmpresa} onChange={(e) => setLocalFields({ ...localFields, diferencialEmpresa: e.target.value })} className={cn("h-12 text-base", errors.diferencialEmpresa && "border-red-500")} />
                {errors.diferencialEmpresa && <p className="text-red-500 text-xs mt-1">{errors.diferencialEmpresa}</p>}
              </div>
            </>)}
          </>);
        })()}
      </motion.div>

      {/* CTA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: hasPillarFields ? 0.6 : 0.5 }}
        className="text-center pt-4"
      >
        <Button
          size="lg"
          onClick={hasPillarFields ? validateAndStart : onStart}
          className="gap-2 text-lg px-8 py-6 bg-[#93000E] hover:bg-[#7a000b] text-white"
        >
          {isFirst ? "Iniciar Avaliação" : `Iniciar ${pilar.nome}`}
          <ArrowRight className="w-5 h-5" />
        </Button>
      </motion.div>
    </motion.div>
  );
}
