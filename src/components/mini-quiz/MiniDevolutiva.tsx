import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { motion } from "framer-motion";
import { Calendar, Download, FileText, Loader2, Trophy } from "lucide-react";
import confetti from "canvas-confetti";
import type { AnaliseVanguard } from "@/lib/vanguard-methodology";
import type { LeadData } from "@/hooks/useMiniQuiz";
import { miniQuizPilares } from "@/data/mini-quiz-perguntas";
import { supabase } from "@/integrations/supabase/client";
import brlLabsLogo from "@/assets/brl-labs-logo.png";

interface MiniDevolutivaProps {
  analise: AnaliseVanguard;
  lead: LeadData | null;
  answers: Record<string, number>;
  onRestart: () => void;
}

export function MiniDevolutiva({ analise, lead, answers, onRestart }: MiniDevolutivaProps) {
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    if (!lead) return;
    setDownloading(true);
    try {
      // Pre-fetch AI gap insights (graceful fallback if it fails)
      let gapInsights;
      try {
        const pilaresInput = miniQuizPilares.map((pilar) => {
          const mat = analise.maturidades.find((m) => m.pilarId === pilar.id);
          return {
            id: pilar.id,
            role: pilar.id,
            nome: pilar.nome,
            mediaLikert: mat?.mediaLikert || 0,
            perguntas: pilar.perguntas
              .filter((q) => answers[q.id] !== undefined)
              .map((q) => ({ texto: q.texto, resposta: answers[q.id] })),
          };
        });

        // 20s timeout — fall back to no insights if the edge function is unreachable/slow
        const insightsPromise = supabase.functions.invoke("generate-mini-quiz-gap-insights", {
          body: {
            pilares: pilaresInput,
            lead: lead ? {
              empresa: lead.empresa,
              segmento: lead.segmento,
              faturamento: lead.faturamento,
              ticketMedio: lead.ticketMedio,
              cnpj: lead.cnpj,
              numeroFuncionarios: lead.numeroFuncionarios,
              possuiCrm: lead.possuiCrm,
              utilizaIa: lead.utilizaIa,
              quantosVendedores: lead.quantosVendedores,
              gestorProjetos: lead.gestorProjetos,
              areaGovernanca: lead.areaGovernanca,
              areaSucessoCliente: lead.areaSucessoCliente,
              trafegoPago: lead.trafegoPago,
              melhorCanalAquisicao: lead.melhorCanalAquisicao,
              diferencialEmpresa: lead.diferencialEmpresa,
            } : undefined,
          },
        });
        const timeoutPromise = new Promise<{ data: null; error: Error }>((resolve) =>
          setTimeout(() => resolve({ data: null, error: new Error("Timeout") }), 20000)
        );
        const { data, error } = await Promise.race([insightsPromise, timeoutPromise]);
        if (error) {
          console.warn("Gap insights failed, continuing without:", error);
        } else if (data && Array.isArray((data as { tabela?: unknown[] }).tabela)) {
          gapInsights = data;
        }
      } catch (insightErr) {
        console.warn("Gap insights call threw, continuing without:", insightErr);
      }

      const { downloadMiniQuizPdf } = await import("./MiniQuizPdf");
      await downloadMiniQuizPdf(analise, lead, gapInsights);
    } catch (err) {
      console.error("PDF download failed:", err);
      alert("Erro ao gerar o PDF. Tente novamente.");
    } finally {
      setDownloading(false);
    }
  };

  // Celebration confetti on mount
  useEffect(() => {
    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const colors = ["#93000E", "#b8001a", "#686868", "#888888"];

    confetti({
      particleCount: 100,
      spread: 100,
      origin: { y: 0.4, x: 0.5 },
      colors,
      scalar: 1.2,
    });

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) {
        clearInterval(interval);
        return;
      }
      const particleCount = 30 * (timeLeft / duration);
      confetti({
        particleCount,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors,
      });
      confetti({
        particleCount,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors,
      });
    }, 250);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-8 max-w-md w-full"
      >
        <img src={brlLabsLogo} alt="BRL Labs" className="w-40 mx-auto" />

        <div>
          <h1 className="text-2xl font-bold mb-2">Mapa de Aceleração de Receita</h1>
          <p className="text-muted-foreground text-sm">
            {lead?.empresa || "Sua Empresa"}
          </p>
        </div>

        <div className="mx-auto w-20 h-20 rounded-full bg-[#93000E]/10 flex items-center justify-center">
          <FileText className="w-10 h-10 text-[#93000E]" />
        </div>

        <p className="text-sm text-muted-foreground">
          Seu mapa está pronto. Clique abaixo para acessar o PDF completo com sua análise de maturidade.
        </p>

        {/* Download button */}
        <Button
          onClick={handleDownloadPdf}
          disabled={downloading || !lead}
          className="gap-2 h-12 text-base shadow-lg shadow-[#686868]/20 font-sora bg-[#686868] hover:bg-[#555555] text-white w-full"
        >
          {downloading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Download className="w-5 h-5" />
          )}
          {downloading ? "Gerando análise..." : "Acessar Meu Mapa de Aceleração"}
        </Button>

        {/* Strategic session card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <Card className="border-[#93000E]/20 bg-gradient-to-b from-[#93000E]/5 to-transparent">
            <CardContent className="pt-6 pb-6 space-y-4">
              <div className="mx-auto w-14 h-14 rounded-full bg-[#93000E]/10 flex items-center justify-center">
                <Trophy className="w-7 h-7 text-[#93000E]" />
              </div>

              <div>
                <h2 className="text-lg font-bold text-[#93000E] mb-2">
                  Parabéns! Você ganhou uma sessão estratégica gratuita
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Marque um horário com um consultor especialista em aceleração de receitas de empresas.
                  Ele vai interpretar e dizer quais dados devem ser priorizados ao fazer os primeiros ajustes na sua operação.
                </p>
              </div>

              <Button
                className="gap-2 h-12 text-base w-full font-sora bg-[#93000E] hover:bg-[#b8001a] text-white shadow-lg shadow-[#93000E]/20"
                onClick={() => {
                  const message = encodeURIComponent("Quero agendar um horário para falar sobre o meu diagnóstico.");
                  window.open(`https://wa.me/556195245830?text=${message}`, "_blank", "noopener,noreferrer");
                }}
              >
                <Calendar className="w-5 h-5" />
                Quero Agendar um Horário
              </Button>
            </CardContent>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  );
}
