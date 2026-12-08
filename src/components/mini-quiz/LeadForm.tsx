import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ArrowRight, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import type { LeadData } from "@/hooks/useMiniQuiz";

interface LeadFormProps {
  onSubmit: (data: LeadData) => void;
}

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : "";
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

export function LeadForm({ onSubmit }: LeadFormProps) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<LeadData>({
    nome: "", email: "", telefone: "",
    empresa: "", segmento: "", faturamento: "", ticketMedio: "", cnpj: "",
    numeroFuncionarios: "",
    possuiCrm: "", utilizaIa: "", quantosVendedores: "",
    gestorProjetos: "", areaGovernanca: "", areaSucessoCliente: "",
    trafegoPago: "", melhorCanalAquisicao: "", diferencialEmpresa: "",
  });
  const [errors, setErrors] = useState<Partial<Record<keyof LeadData, string>>>({});

  const validate = () => {
    const newErrors: Partial<Record<keyof LeadData, string>> = {};
    if (!form.nome.trim()) newErrors.nome = "Nome é obrigatório";
    if (!form.email.trim()) newErrors.email = "E-mail é obrigatório";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) newErrors.email = "E-mail inválido";
    if (!form.telefone.trim()) newErrors.telefone = "Telefone é obrigatório";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) onSubmit(form);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-lg mx-auto space-y-8"
    >
      {/* Header */}
      <div className="text-center space-y-4">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="flex justify-center mb-4"
        >
          <img src={brlLabsLogo} alt="BRL Labs" className="h-10" />
        </motion.div>

        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="w-20 h-20 rounded-2xl mx-auto flex items-center justify-center bg-gradient-to-br from-[#93000E] to-[#b8001a]"
        >
          <Sparkles className="w-10 h-10 text-white" />
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-3xl font-bold"
        >
          Mapa de Aceleração de Receita
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="text-lg text-[#93000E] font-medium"
        >
          Teste e descubra, em minutos, o nível de maturidade da sua gestão empresarial e saiba quais os gargalos estão limitando seu crescimento, lucro e previsibilidade.
        </motion.p>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-muted-foreground max-w-md mx-auto"
        >
          Ao final, receba um mapa estratégico para corrigir e acelerar o crescimento da receita no seu negócio, sem contratar um único funcionário.
        </motion.p>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          className="text-muted-foreground max-w-md mx-auto font-semibold"
        >
          Leva menos de 2 minutos.
        </motion.p>
      </div>

      <AnimatePresence mode="wait">
        {!showForm ? (
          /* CTA Button — reveals the form */
          <motion.div
            key="cta"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ delay: 0.4 }}
            className="text-center"
          >
            <Button
              size="lg"
              onClick={() => setShowForm(true)}
              className="w-full gap-2 text-lg py-6 bg-[#93000E] hover:bg-[#7a000b] text-white"
            >
              Quero Começar
              <ArrowRight className="w-5 h-5" />
            </Button>
          </motion.div>
        ) : (
          /* Form — shown after clicking the button */
          <motion.form
            key="form"
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div>
              <Input
                placeholder="Seu nome completo"
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                className={cn("h-12 text-base", errors.nome && "border-red-500")}
                autoFocus
              />
              {errors.nome && <p className="text-red-500 text-xs mt-1">{errors.nome}</p>}
            </div>

            <div>
              <Input
                type="email"
                placeholder="Seu melhor e-mail"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={cn("h-12 text-base", errors.email && "border-red-500")}
              />
              {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
            </div>

            <div>
              <Input
                placeholder="Telefone / WhatsApp"
                inputMode="tel"
                value={form.telefone}
                onChange={(e) => setForm({ ...form, telefone: formatPhone(e.target.value) })}
                className={cn("h-12 text-base", errors.telefone && "border-red-500")}
                maxLength={15}
              />
              {errors.telefone && <p className="text-red-500 text-xs mt-1">{errors.telefone}</p>}
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full gap-2 text-lg py-6 bg-[#93000E] hover:bg-[#7a000b] text-white"
            >
              Começar Agora
              <ArrowRight className="w-5 h-5" />
            </Button>
          </motion.form>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
