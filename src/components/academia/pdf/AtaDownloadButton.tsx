import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { AtaConteudo } from "@/hooks/academia/useAcademiaAta";

/**
 * Baixar a ata em PDF.
 *
 * O `import()` dentro do clique não é preferência de estilo: `@react-pdf` é um
 * dos chunks mais pesados do pacote, e a tela de reuniões do aluno abriria
 * carregando um renderizador de PDF que a maioria nunca usa. É o mesmo padrão
 * dos botões de PDF do CORE.
 */
export function AtaDownloadButton({
  ata,
  data,
  kind,
  titulo,
  professor,
  aluno,
  variant = "outline",
  size = "sm",
}: {
  ata: AtaConteudo;
  data: string;
  kind?: string;
  titulo?: string | null;
  professor?: string | null;
  aluno?: string | null;
  variant?: "outline" | "ghost" | "default";
  size?: "sm" | "default";
}) {
  const [baixando, setBaixando] = useState(false);
  const { toast } = useToast();

  const baixar = async () => {
    setBaixando(true);
    try {
      const [{ AtaDaReuniaoPdf }, { downloadPdf }] = await Promise.all([
        import("@/components/academia/pdf/AtaDaReuniaoPdf"),
        import("@/components/core/pdf/pdf-base"),
      ]);
      await downloadPdf(
        <AtaDaReuniaoPdf
          ata={ata}
          data={data}
          kind={kind}
          titulo={titulo}
          professor={professor}
          aluno={aluno}
        />,
        `ata-${data}`,
      );
    } catch (e) {
      // Falha silenciosa aqui seria um botão que não faz nada — o pior estado
      // possível, porque a pessoa clica de novo achando que errou o clique.
      toast({
        title: "Não deu para gerar o PDF",
        description: e instanceof Error ? e.message : "Tente de novo.",
        variant: "destructive",
      });
    } finally {
      setBaixando(false);
    }
  };

  return (
    <Button variant={variant} size={size} onClick={baixar} disabled={baixando}>
      {baixando ? (
        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
      ) : (
        <Download className="mr-1.5 h-4 w-4" />
      )}
      Baixar PDF
    </Button>
  );
}
