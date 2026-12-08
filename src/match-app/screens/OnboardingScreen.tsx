import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, Compass, Handshake, MessageCircle } from "lucide-react";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { cn } from "@/lib/utils";
import { PrimaryButton } from "../components/ui";
import { BasicsSection, ContactsSection, PhotosSection, PublishSection, SectorsSection } from "./profile/sections";
import { ProductEditor } from "./profile/ProductsScreens";
import { useMatchNav } from "../lib/nav";

// Primeiro acesso: 3 telas explicando o app + perfil em passos curtos.
// Cada passo grava na hora (o primeiro cria o perfil em rascunho), então dá
// para parar no meio e continuar depois pelo "Editar perfil".
//
// A etapa fica no endereço (?intro=N / ?passo=N): o botão de voltar da tela e
// o voltar do próprio celular (Android) recuam uma etapa, sem sair do cadastro.

const INTRO = [
  {
    icon: Compass,
    title: "Descubra empresas",
    text: "Veja, uma por vez, as empresas da rede BRL: o que fazem, onde estão e o que vendem.",
  },
  {
    icon: Handshake,
    title: "Dê Match",
    text: "Arraste para a direita na empresa com quem quer fazer negócio. Se ela também der match em você, é Match mútuo!",
  },
  {
    icon: MessageCircle,
    title: "Converse e feche negócio",
    text: "Com o Match mútuo, vocês conversam por aqui — texto, áudio e foto — ou pelo WhatsApp.",
  },
];

const STEPS = ["Logo", "Apresentação", "Setores", "Contato", "Produto", "Publicar"] as const;

export function OnboardingScreen() {
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const passo = params.get("passo");
  const step = passo !== null ? Math.min(Math.max(Number(passo) || 0, 0), STEPS.length - 1) : null;
  const intro = Math.min(Math.max(Number(params.get("intro")) || 0, 0), INTRO.length - 1);

  const setIntro = (n: number) => setParams({ intro: String(n) });
  const next = () => setParams({ passo: String(step === null ? 0 : step + 1) });
  const finish = () => navigate(paths.descobrir, { replace: true });

  // Volta uma etapa. Se viemos de outra etapa, é o "voltar" do histórico (igual
  // ao botão do celular); se a página abriu direto numa etapa, calcula a anterior.
  const back = () => {
    if (location.key !== "default") {
      navigate(-1);
      return;
    }
    if (step === null) setParams({ intro: String(Math.max(intro - 1, 0)) }, { replace: true });
    else if (step === 0) setParams({ intro: String(INTRO.length - 1) }, { replace: true });
    else setParams({ passo: String(step - 1) }, { replace: true });
  };

  if (step === null) {
    const slide = INTRO[intro];
    const Icon = slide.icon;
    const last = intro === INTRO.length - 1;
    return (
      <div className="flex min-h-[var(--match-screen-min,100dvh)] flex-col bg-white px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(20px,env(safe-area-inset-top))]">
        <div className="relative flex h-11 items-center justify-center">
          {intro > 0 ? <BackButton onClick={back} /> : null}
          <MatchLogo variant="light" size={40} />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div className="flex h-28 w-28 items-center justify-center rounded-full" style={{ background: "var(--match-accent-soft)" }}>
            <Icon className="h-12 w-12 text-[var(--match-navy)]" />
          </div>
          <h1 className="mt-8 text-2xl font-bold text-[var(--match-grey-shadow)]">{slide.title}</h1>
          <p className="mt-3 max-w-xs text-[15px] text-[var(--match-grey-medium)]">{slide.text}</p>
        </div>
        <div className="mb-6 flex justify-center gap-2">
          {INTRO.map((_, i) => (
            <span key={i} className={cn("h-2 rounded-full transition-all", i === intro ? "w-6 bg-[var(--match-navy)]" : "w-2 bg-[var(--match-border)]")} />
          ))}
        </div>
        <PrimaryButton onClick={() => (last ? next() : setIntro(intro + 1))}>
          {last ? "Montar meu perfil" : "Próximo"}
        </PrimaryButton>
        {!last ? (
          <button type="button" onClick={next} className="mt-3 h-10 text-sm font-semibold text-[var(--match-grey-medium)]">
            Pular introdução
          </button>
        ) : null}
      </div>
    );
  }

  const titles = [
    "Coloque a cara da sua empresa",
    "Conte o que sua empresa faz",
    "Com quem vocês querem fazer negócio?",
    "Como falar com vocês?",
    "O que vocês vendem?",
    "Tudo pronto para aparecer!",
  ];

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]">
      <div className="px-5">
        <div className="relative mb-2 flex h-11 items-center">
          <BackButton onClick={back} />
        </div>
        <div className="flex gap-1.5">
          {STEPS.map((s, i) => (
            <span key={s} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-[var(--match-navy)]" : "bg-[var(--match-border)]")} />
          ))}
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">
          Passo {step + 1} de {STEPS.length}
        </p>
        <h1 className="mt-1 text-[22px] font-bold text-[var(--match-grey-shadow)]">{titles[step]}</h1>
      </div>
      <div className="px-5 pt-5">
        {step === 0 ? <PhotosSection onDone={next} doneLabel="Continuar" /> : null}
        {step === 1 ? <BasicsSection onDone={next} doneLabel="Continuar" /> : null}
        {step === 2 ? <SectorsSection onDone={next} doneLabel="Continuar" /> : null}
        {step === 3 ? <ContactsSection onDone={next} doneLabel="Continuar" requireOne /> : null}
        {step === 4 ? (
          <>
            <ProductEditor productId={null} onDone={next} doneLabel="Salvar e continuar" />
            <button type="button" onClick={next} className="mt-3 h-11 w-full text-sm font-semibold text-[var(--match-grey-medium)]">
              Fazer isso depois
            </button>
          </>
        ) : null}
        {step === 5 ? <PublishSection onDone={finish} doneLabel="Começar a descobrir" /> : null}
      </div>
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Voltar"
      onClick={onClick}
      className="absolute -left-2 flex h-11 items-center gap-0.5 rounded-full pl-1 pr-3 text-[15px] font-semibold text-[var(--match-grey-shadow)] active:bg-black/5"
    >
      <ChevronLeft className="h-6 w-6" />
      Voltar
    </button>
  );
}
