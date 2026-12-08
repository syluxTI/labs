import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { Award, Download, Loader2 } from "lucide-react";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";
import { ACADEMIA_CONFETTI_COLORS } from "@/lib/academia/marca";
import { SeloConquista } from "./SeloConquista";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { ACADEMIA_KEY, academiaRpc } from "@/hooks/academia/academiaDb";
import { baixarBytes, carimbarNome } from "@/lib/academia/certificado";

/**
 * Certificado do aluno que concluiu.
 *
 * A arte é o PDF que a equipe subiu; o nome de quem concluiu é carimbado por
 * cima na hora do download, com o `full_name` do perfil na plataforma — não a
 * empresa.
 *
 * O carimbo acontece aqui, no navegador, e não no servidor: o arquivo já
 * precisa vir para a máquina do aluno de qualquer jeito, e assim não há uma
 * função de borda para manter só para desenhar uma linha de texto.
 *
 * Não renderiza nada quando o aluno não concluiu ou quando não há arquivo
 * cadastrado. A RPC devolve vazio nos dois casos — esta tela não decide quem
 * pode baixar.
 */

const BUCKET = "academia-certificados";

interface ArquivoCertificado {
  file_path: string;
  file_name: string;
  concluido_em: string;
  codigo: string;
  aluno_nome: string;
  nome_topo_pct: number;
  nome_x_pct: number;
  nome_tamanho: number;
}

function useCertificadoArquivo() {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "certificado-arquivo"],
    queryFn: async (): Promise<ArquivoCertificado | null> => {
      const { data, error } = await academiaRpc("meu_certificado_arquivo");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as ArquivoCertificado) ?? null;
    },
  });
}

export function CartaoCertificado() {
  const { data: cert } = useCertificadoArquivo();
  const [baixando, setBaixando] = useState(false);
  const semMovimento = useReducedMotion();

  // Celebra na PRIMEIRA vez que o cartão aparece, não a cada visita.
  //
  // O aluno volta aqui para rebaixar o certificado; confete toda vez viraria
  // tique, o mesmo cuidado que a tela de resultado do diagnóstico já toma.
  const [celebrar, setCelebrar] = useState(false);
  useEffect(() => {
    if (!cert) return;
    const chave = `academia:certificado-celebrado:${cert.codigo}`;
    if (sessionStorage.getItem(chave)) return;
    sessionStorage.setItem(chave, "1");
    setCelebrar(true);
  }, [cert]);

  useVanguardConfetti(celebrar, {
    colors: ACADEMIA_CONFETTI_COLORS,
    duration: 3500,
    initialParticleCount: 140,
    autoDismissMs: 3700,
    onAutoDismiss: () => setCelebrar(false),
  });

  if (!cert) return null;

  async function baixar() {
    setBaixando(true);
    try {
      const { data, error } = await supabase.storage.from(BUCKET).download(cert!.file_path);
      if (error || !data) throw error ?? new Error("Certificado indisponível");

      const bytes = await carimbarNome(await data.arrayBuffer(), cert!.aluno_nome, {
        topoPct: Number(cert!.nome_topo_pct),
        xPct: Number(cert!.nome_x_pct),
        tamanho: Number(cert!.nome_tamanho),
      });
      baixarBytes(bytes, `certificado-academia-do-gestor-${cert!.codigo}.pdf`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o certificado");
    } finally {
      setBaixando(false);
    }
  }

  return (
    <motion.section
      initial={semMovimento ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 200, damping: 24 }}
      className="rounded-xl border border-brl-primary/30 bg-brl-primary/5 p-6 text-center"
    >
      <SeloConquista icone={Award} tamanho="grande" className="mx-auto w-fit" />
      <h2 className="mt-4 text-lg font-semibold">Programa concluído</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
        Você terminou a Academia Empresarial do Gestor. O certificado sai no nome de{" "}
        <strong>{cert.aluno_nome}</strong>.
      </p>
      <Button className="mt-4 gap-2" disabled={baixando} onClick={baixar}>
        {baixando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        Baixar certificado
      </Button>
      <p className="mt-3 text-xs text-muted-foreground">Código {cert.codigo}</p>
    </motion.section>
  );
}
