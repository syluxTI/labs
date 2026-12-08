import { lazy, Suspense, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { FolderDown } from "lucide-react";
import { ENTREGAVEIS, type Entregavel } from "@/data/academia/entregaveis";
import { CartaoEntregavel } from "@/components/academia/CartaoEntregavel";
import type { Retangulo } from "@/components/academia/AreaPrincipal";
import { SkeletonCards } from "@/components/shared/Skeletons";
import { BLOQUEIO_PADRAO, useEntregaveisBloqueados } from "@/hooks/academia/useEntregaveisConfig";

const PainelEntregavel = lazy(() =>
  import("@/components/academia/PainelEntregavel").then((m) => ({ default: m.PainelEntregavel })),
);

const SUAVE = [0.16, 1, 0.3, 1] as [number, number, number, number];
const GRADE = "grid list-none gap-5 p-0 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

interface Aberto {
  entregavel: Entregavel;
  origem: Retangulo;
}

export default function AcademiaEntregaveis() {
  const semMovimento = useReducedMotion();
  const { data: bloqueios, isLoading } = useEntregaveisBloqueados();
  const [aberto, setAberto] = useState<Aberto | null>(null);

  const mapaDeBloqueios = bloqueios ?? BLOQUEIO_PADRAO;
  const temBloqueado = ENTREGAVEIS.some((e) => mapaDeBloqueios[e.id]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-4 md:p-6">
      <motion.header
        initial={semMovimento ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: semMovimento ? 0 : 0.4, ease: SUAVE }}
        className="flex items-start gap-4 border-b border-border pb-5"
      >
        <span
          className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: "hsl(var(--brl-primary) / 0.12)",
            color: "hsl(var(--brl-primary))",
          }}
        >
          <FolderDown className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Entregáveis</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Os documentos que a sua empresa constrói ao longo do programa. Clique em um cartão
            para abrir o entregável aqui mesmo e preencher com o seu time: tudo o que você digita
            fica salvo na sua conta.
            {temBloqueado ? " Os cartões com cadeado ainda não estão liberados." : ""}
          </p>
        </div>
      </motion.header>

      {isLoading ? (
        <SkeletonCards
          count={ENTREGAVEIS.length}
          className={GRADE}
          cardClassName="h-[232px] rounded-2xl"
          label="Carregando entregáveis"
        />
      ) : (
        <ul className={GRADE}>
          {ENTREGAVEIS.map((entregavel, indice) => (
            <li key={entregavel.id} className="flex">
              <CartaoEntregavel
                entregavel={entregavel}
                indice={indice}
                onAbrir={(alvo, origem) => setAberto({ entregavel: alvo, origem })}
                bloqueado={mapaDeBloqueios[entregavel.id] ?? false}
              />
            </li>
          ))}
        </ul>
      )}

      {aberto && (
        <Suspense fallback={null}>
          <PainelEntregavel
            key={aberto.entregavel.id}
            entregavel={aberto.entregavel}
            origem={aberto.origem}
            onFechado={() => setAberto(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
