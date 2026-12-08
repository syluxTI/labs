import { Users } from 'lucide-react';
import { VendedorIdealActivity } from '@/components/maestro/activities/VendedorIdealActivity';

export default function VendedorIdealPage() {
  return (
    <div className="max-w-[88rem] mx-auto pb-16">
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card border border-border/60 px-6 md:px-12 pt-10 md:pt-14 pb-10 md:pb-14 mb-10">
        <span
          aria-hidden="true"
          className="select-none pointer-events-none absolute -top-8 -right-6 md:-right-4 text-[10rem] md:text-[16rem] leading-none font-black tracking-tighter text-primary/[0.07]"
        >
          VI
        </span>
        <p className="relative flex items-center gap-2 text-sm font-bold uppercase tracking-[0.25em] text-primary">
          <Users className="w-3.5 h-3.5" />
          Ferramenta
        </p>
        <h1 className="relative mt-5 text-3xl md:text-5xl font-black tracking-tight text-foreground leading-[1.05]">
          Perfil do Vendedor Ideal — Método Maestro
        </h1>
        <p className="relative mt-3 text-base md:text-lg text-muted-foreground leading-relaxed max-w-3xl">
          Descreva seu modelo comercial e produto. O Maestro monta a tríade
          {' '}<strong>Soft / Hard / Fit</strong>, os red flags do anti-perfil, 3
          perguntas de triagem e um teste prático de 30 minutos para usar no
          processo seletivo.
        </p>
      </header>

      <VendedorIdealActivity />
    </div>
  );
}
