import { Link } from "react-router-dom";
import { ArrowRight, BarChart3, Users, Target, TrendingUp, Shield, BookOpen, CheckCircle2, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import vanguardLogo from "@/assets/vanguard-product-logo.png";
import brlLogo from "@/assets/brl-labs-logo.png";

const pillars = [
  { name: "Estratégia", color: "hsl(var(--pillar-strategy))", icon: Target },
  { name: "Pessoas", color: "hsl(var(--pillar-people))", icon: Users },
  { name: "Liderança", color: "hsl(var(--pillar-leadership))", icon: Shield },
  { name: "Receita", color: "hsl(var(--pillar-revenue))", icon: TrendingUp },
  { name: "Processos", color: "hsl(var(--pillar-processes))", icon: BarChart3 },
];

const steps = [
  { num: "01", title: "Onboarding", desc: "Conheça a metodologia e alinhe expectativas com nossa equipe." },
  { num: "02", title: "Insight 360°", desc: "Responda ao diagnóstico completo em 5 pilares estratégicos." },
  { num: "03", title: "Devolutiva", desc: "Receba um relatório inteligente com insights gerados por IA." },
  { num: "04", title: "Plano de Ação", desc: "Construa KRs e ações 5W2H personalizadas para sua empresa." },
  { num: "05", title: "Consultoria", desc: "Acompanhamento contínuo com consultores especializados." },
];

const features = [
  { icon: BarChart3, title: "Diagnóstico 360°", description: "Avaliação completa em 5 pilares estratégicos com metodologia proprietária de maturidade empresarial." },
  { icon: Target, title: "Plano de Ação com KRs", description: "Planejamento estratégico com KRs, 5W2H e indicadores personalizados para sua empresa." },
  { icon: Users, title: "Consultoria Especializada", description: "Sessões com consultores via Google Calendar e Google Meet integrados à plataforma." },
  { icon: TrendingUp, title: "Devolutiva com IA", description: "Relatório inteligente gerado por IA com insights e recomendações acionáveis." },
  { icon: Shield, title: "Dados Seguros", description: "Seus dados protegidos com criptografia, controle de acesso por função (RBAC) e infraestrutura Supabase." },
  { icon: BookOpen, title: "Trilhas de Aprendizado", description: "Conteúdos e trilhas educacionais para capacitar sua equipe nos pilares avaliados." },
];

const Index = () => {
  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* ── Header ── */}
      <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md px-6 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <img src={vanguardLogo} alt="Vanguard logo" className="h-8" />
            <span className="text-lg font-bold tracking-tight">BRL Vanguard</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <a href="#pilares" className="hover:text-foreground transition-colors">Pilares</a>
            <a href="#como-funciona" className="hover:text-foreground transition-colors">Como Funciona</a>
            <a href="#recursos" className="hover:text-foreground transition-colors">Recursos</a>
          </nav>
          <Link to="/login">
            <Button size="sm">Entrar</Button>
          </Link>
        </div>
      </header>

      {/* ── Hero ── */}
      <section className="relative px-6 py-24 md:py-32 text-center">
        <div className="absolute inset-0 bg-gradient-to-b from-primary/5 via-transparent to-transparent pointer-events-none" />
        <div className="relative mx-auto max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-secondary/50 px-4 py-1.5 text-xs font-medium text-muted-foreground mb-8">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            Plataforma de Maturidade Empresarial
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.1]">
            Acelere o crescimento do seu negócio com{" "}
            <span className="text-primary">diagnóstico 360°</span>
          </h1>
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed max-w-2xl mx-auto">
            O BRL Vanguard avalia os pilares de Estratégia, Pessoas, Liderança, Receita e Processos para construir um plano de ação personalizado e acelerar seus resultados.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row justify-center gap-4">
            <Link to="/login">
              <Button size="lg" className="w-full sm:w-auto text-base px-8">
                Acessar Plataforma <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <a href="#como-funciona">
              <Button variant="outline" size="lg" className="w-full sm:w-auto text-base px-8">
                Saiba mais <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </a>
          </div>
        </div>
      </section>

      {/* ── Pilares ── */}
      <section id="pilares" className="px-6 py-16 md:py-20">
        <div className="mx-auto max-w-5xl text-center">
          <h2 className="text-2xl font-bold mb-3">5 Pilares de Maturidade</h2>
          <p className="text-muted-foreground mb-12 max-w-xl mx-auto">
            Cada pilar é avaliado individualmente para gerar um retrato completo da sua empresa.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {pillars.map((p) => (
              <div
                key={p.name}
                className="group relative rounded-xl border border-border bg-card p-6 text-center transition-all hover:shadow-lg hover:-translate-y-1"
              >
                <div
                  className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-lg"
                  style={{ backgroundColor: `${p.color}15` }}
                >
                  <p.icon className="h-6 w-6" style={{ color: p.color }} />
                </div>
                <span className="text-sm font-semibold">{p.name}</span>
                <div
                  className="absolute bottom-0 left-1/2 -translate-x-1/2 h-0.5 w-0 rounded-full transition-all group-hover:w-3/4"
                  style={{ backgroundColor: p.color }}
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Como Funciona ── */}
      <section id="como-funciona" className="border-t border-border bg-secondary/30 px-6 py-16 md:py-20">
        <div className="mx-auto max-w-4xl">
          <h2 className="text-2xl font-bold text-center mb-3">Como Funciona</h2>
          <p className="text-muted-foreground text-center mb-12 max-w-xl mx-auto">
            Uma jornada estruturada do diagnóstico à execução.
          </p>
          <div className="space-y-6">
            {steps.map((s, i) => (
              <div key={s.num} className="flex items-start gap-5">
                <div className="flex-shrink-0 flex items-center justify-center h-10 w-10 rounded-full bg-primary text-primary-foreground font-bold text-sm">
                  {s.num}
                </div>
                <div className="flex-1 border-b border-border pb-6">
                  <h3 className="font-semibold text-base">{s.title}</h3>
                  <p className="text-sm text-muted-foreground mt-1">{s.desc}</p>
                </div>
                {i < steps.length - 1 && (
                  <div className="hidden sm:block flex-shrink-0 w-10" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Recursos ── */}
      <section id="recursos" className="px-6 py-16 md:py-20">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-bold text-center mb-3">Recursos da Plataforma</h2>
          <p className="text-muted-foreground text-center mb-12 max-w-xl mx-auto">
            Tudo o que você precisa para transformar dados em ação.
          </p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className="rounded-xl border border-border bg-card p-6 transition-all hover:shadow-md">
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="mb-2 font-semibold">{f.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="border-t border-border bg-primary/5 px-6 py-16 md:py-20 text-center">
        <div className="mx-auto max-w-2xl">
          <h2 className="text-2xl font-bold mb-4">Pronto para evoluir sua empresa?</h2>
          <p className="text-muted-foreground mb-8">
            Comece agora o diagnóstico 360° e receba um plano de ação personalizado.
          </p>
          <Link to="/login">
            <Button size="lg" className="text-base px-10">
              Começar Agora <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* ── Trust / Compliance ── */}
      <section className="border-t border-border px-6 py-12">
        <div className="mx-auto max-w-4xl">
          <div className="flex justify-center text-center">
            <div className="flex flex-col items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              <span className="text-sm font-medium">LGPD Compliance</span>
              <span className="text-xs text-muted-foreground">
                <Link to="/privacy" className="underline hover:text-foreground transition-colors">
                  Política de Privacidade
                </Link>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="border-t border-border px-6 py-8 bg-secondary/20">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            <img src={brlLogo} alt="BRL Labs" className="h-6" />
            <span className="text-sm text-muted-foreground">
              © {new Date().getFullYear()} BRL Labs. Todos os direitos reservados.
            </span>
          </div>
          <div className="flex gap-6 text-sm">
            <Link to="/privacy" className="text-muted-foreground hover:text-foreground transition-colors">
              Politica de Privacidade
            </Link>
            <Link to="/terms" className="text-muted-foreground hover:text-foreground transition-colors">
              Termos de Uso
            </Link>
            <Link to="/login" className="text-muted-foreground hover:text-foreground transition-colors">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Index;
