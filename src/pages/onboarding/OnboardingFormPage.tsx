// Página pública do formulário de onboarding pós-contrato ClickSign (fase 4).
// Rota: /onboarding/:token (sem login — o token do magic link é a chave).
//
// Estilo "typeform" do repo (PerfilEmpresa.tsx): uma pergunta por tela, slide
// com framer-motion, Enter avança, escolha auto-avança, barra de progresso —
// tudo sobre a capa full-bleed do produto (src/assets/onboarding/capa-*.png).
//
// Navegação lateral (canto superior esquerdo): lista as perguntas por seção
// marcando respondidas/pendentes e permite pular entre elas. Fixa a partir de
// xl; abaixo disso vira gaveta atrás do botão "Perguntas" do cabeçalho.
//
// Fluxo: desafio do e-mail (digite o e-mail do contrato) → contexto com
// prefill via onboarding-form-context → intro com os dados travados do
// contrato → perguntas uma a uma (onboarding-fields.ts) → uploads via signed
// URLs → onboarding-form-submit. Estados terminais do link: expirado,
// bloqueado (5 erros de desafio), já respondido, inexistente.
//
// Campos preenchidos a partir do contrato NÃO viram perguntas: aparecem
// travados na intro. O servidor também os sobrescreve na submissão — o
// bloqueio real é lá; aqui é só a UI honesta sobre isso. Os valores seguem
// em `values` para o payload passar no REQUIRED_BY_PRODUCT do submit.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ImagePlus,
  ListChecks,
  Loader2,
  Lock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import capaIron from "@/assets/onboarding/capa-iron.png";
import capaVanguard from "@/assets/onboarding/capa-vanguard.png";
import {
  type FieldDef,
  PRODUCT_TITLE,
  SECTIONS_BY_PRODUCT,
  maskFieldValue,
  normalizeFieldValue,
  validateField,
} from "./onboarding-fields";

const UPLOAD_BUCKET = "onboarding-uploads";

const CAPA_BY_PRODUCT: Record<string, string> = {
  iron: capaIron,
  vanguard: capaVanguard,
};

interface FormContext {
  status: string;
  produto?: string;
  prefill?: Partial<Record<string, string | null>>;
  uploads?: Record<string, { path: string; token: string }>;
  blocked?: boolean;
}

type Phase =
  | { name: "challenge"; error?: string; blocked?: boolean }
  | { name: "loading" }
  | { name: "form"; context: FormContext }
  // provision: desfecho do provisionamento no backend — "created" (conta nova,
  // credenciais por e-mail), "attached" (cliente recorrente: produto liberado
  // na conta que já existia) ou qualquer outro/ausente (o time resolve).
  | { name: "done"; context: FormContext; provision?: string }
  | {
      name: "terminal";
      kind: "not_found" | "expired" | "blocked" | "submitted";
    };

const TERMINAL_COPY: Record<string, { title: string; body: string }> = {
  not_found: {
    title: "Link inválido",
    body: "Este link não existe ou foi substituído por um mais recente. Confira o e-mail mais novo que você recebeu ou fale com o nosso time.",
  },
  expired: {
    title: "Link expirado",
    body: "Este link passou da validade. Fale com o nosso time para receber um novo.",
  },
  blocked: {
    title: "Link bloqueado",
    body: "Este link foi bloqueado após várias tentativas de acesso. Fale com o nosso time para desbloquear.",
  },
  submitted: {
    title: "Formulário já enviado",
    body: "As respostas deste formulário já foram registradas. Obrigado!",
  },
};

// Mesmas variants/transition do PerfilEmpresa.tsx — o slide "typeform" da casa.
const slideVariants = {
  enter: (direction: number) => ({ x: direction > 0 ? 200 : -200, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: direction > 0 ? -200 : 200, opacity: 0 }),
};

const slideTransition = {
  type: "tween" as const,
  ease: [0.25, 0.46, 0.45, 0.94] as const,
  duration: 0.3,
};

const INPUT_CLS =
  "h-12 w-full rounded-xl border border-white/25 bg-white/10 px-4 text-base text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/60 [color-scheme:dark]";

const GLASS_CLS =
  "rounded-2xl border border-white/15 bg-white/10 backdrop-blur-md";

interface Step {
  field: FieldDef;
  sectionTitle: string;
  sectionDescription?: string;
}

const OnboardingFormPage = () => {
  const { token = "" } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<Phase>({ name: "challenge" });
  const [email, setEmail] = useState("");
  // -1 = intro; 0..N-1 = perguntas.
  const [step, setStep] = useState(-1);
  const [direction, setDirection] = useState(1);
  const [values, setValues] = useState<Record<string, string>>({});
  const [lockedFields, setLockedFields] = useState<Set<string>>(new Set());
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Gaveta da navegação (só abaixo de xl; a partir de xl a barra é fixa).
  const [navOpen, setNavOpen] = useState(false);

  const context =
    phase.name === "form" || phase.name === "done" ? phase.context : null;
  const produto = context?.produto ?? null;
  const sections = useMemo(
    () => (produto ? SECTIONS_BY_PRODUCT[produto] ?? [] : []),
    [produto],
  );

  // Perguntas do wizard: campos editáveis e visíveis (showIf) na ordem das
  // seções. Recalculado quando uma resposta muda a visibilidade (ex.:
  // possui_filhos = "Sim" insere os campos dos filhos logo em seguida).
  const steps = useMemo<Step[]>(() => {
    const out: Step[] = [];
    for (const section of sections) {
      for (const field of section.fields) {
        if (lockedFields.has(field.id)) continue;
        if (field.showIf && !field.showIf.anyOf.includes(values[field.showIf.field] ?? "")) {
          continue;
        }
        out.push({
          field,
          sectionTitle: section.title,
          sectionDescription: section.description,
        });
      }
    }
    return out;
  }, [sections, lockedFields, values]);

  const currentStep = step >= 0 && step < steps.length ? steps[step] : null;
  const isLastStep = step === steps.length - 1;

  // Estado de cada pergunta para a barra de navegação: respondida = passa na
  // mesma checagem que o botão Continuar usa (arquivo anexado / validateField).
  const answeredSteps = useMemo(
    () =>
      steps.map(({ field }) =>
        field.type === "file"
          ? !!files[field.id]
          : validateField(field, values[field.id] ?? "") === null,
      ),
    [steps, values, files],
  );

  const answeredCount = answeredSteps.filter(Boolean).length;

  // Pular é livre para trás e até a primeira pendente — assim a navegação não
  // vira um atalho para deixar obrigatória em branco e cair direto no envio.
  const firstUnanswered = answeredSteps.indexOf(false);
  const maxNavigable =
    firstUnanswered === -1 ? steps.length - 1 : firstUnanswered;

  // Perguntas agrupadas por seção (na ordem do wizard) para a barra lateral.
  const navGroups = useMemo(() => {
    const groups: { title: string; items: { index: number; field: FieldDef }[] }[] = [];
    steps.forEach(({ field, sectionTitle }, index) => {
      const last = groups[groups.length - 1];
      if (!last || last.title !== sectionTitle) {
        groups.push({ title: sectionTitle, items: [] });
      }
      groups[groups.length - 1].items.push({ index, field });
    });
    return groups;
  }, [steps]);

  const lockedSummary = useMemo(
    () =>
      sections
        .flatMap((s) => s.fields)
        .filter((f) => lockedFields.has(f.id))
        .map((f) => ({ field: f, value: values[f.id] ?? "" })),
    [sections, lockedFields, values],
  );

  const setValue = (field: FieldDef, value: string) => {
    const masked = maskFieldValue(field, value);
    setValues((prev) => ({ ...prev, [field.id]: masked }));
    setFieldError(null);
  };

  const startChallenge = async () => {
    if (!email.trim()) return;
    setPhase({ name: "loading" });
    const { data, error } = await supabase.functions.invoke(
      "onboarding-form-context",
      { body: { token, email } },
    );
    if (error || !data?.status) {
      setPhase({
        name: "challenge",
        error: "Não foi possível verificar agora. Tente novamente.",
      });
      return;
    }
    const ctx = data as FormContext;
    if (ctx.status === "ok") {
      const prefillValues: Record<string, string> = {};
      const locked = new Set<string>();
      const sectionDefs = SECTIONS_BY_PRODUCT[ctx.produto ?? ""] ?? [];
      for (const section of sectionDefs) {
        for (const field of section.fields) {
          const prefill = field.prefillKey ? ctx.prefill?.[field.prefillKey] : null;
          if (prefill) {
            prefillValues[field.id] = prefill;
            locked.add(field.id);
          }
        }
      }
      setValues(prefillValues);
      setLockedFields(locked);
      setStep(-1);
      setDirection(1);
      setPhase({ name: "form", context: ctx });
      return;
    }
    if (ctx.status === "challenge_failed") {
      setPhase({
        name: "challenge",
        error: ctx.blocked
          ? "Número máximo de tentativas atingido — o link foi bloqueado."
          : "E-mail não confere com o do contrato. Tente novamente.",
        blocked: ctx.blocked,
      });
      return;
    }
    if (["not_found", "expired", "blocked", "submitted"].includes(ctx.status)) {
      setPhase({ name: "terminal", kind: ctx.status as never });
      return;
    }
    setPhase({
      name: "challenge",
      error: "Não foi possível verificar agora. Tente novamente.",
    });
  };

  const submit = useCallback(async () => {
    if (!context || sending) return;
    setSending(true);
    setSubmitError(null);

    // Respostas normalizadas pro formato de storage dos cadastros (CNPJ/CPF
    // só dígitos, telefone E.164, e-mail minúsculo). Os valores travados do
    // contrato já vêm normalizados e o servidor os sobrescreve de todo modo.
    const respostas: Record<string, string> = { ...values };
    for (const { field } of steps) {
      if (field.id in respostas) {
        respostas[field.id] = normalizeFieldValue(field, respostas[field.id]);
      }
    }

    // Uploads (signed URLs do contexto); os paths entram nas respostas.
    for (const { field } of steps) {
      if (field.type !== "file" || !field.uploadKind) continue;
      const file = files[field.id];
      const upload = context.uploads?.[field.uploadKind];
      if (!file || !upload) continue;
      const { error: upErr } = await supabase.storage
        .from(UPLOAD_BUCKET)
        .uploadToSignedUrl(upload.path, upload.token, file, {
          contentType: file.type || "application/octet-stream",
        });
      if (upErr) {
        setSending(false);
        setSubmitError(
          `Falha ao enviar o arquivo "${field.label}". Tente de novo ou remova o arquivo.`,
        );
        return;
      }
      respostas[`${field.id}_path`] = upload.path;
    }

    const { data, error } = await supabase.functions.invoke(
      "onboarding-form-submit",
      { body: { token, email, produto: context.produto, respostas } },
    );
    setSending(false);
    if (error || !data?.status) {
      setSubmitError(
        "Não foi possível enviar agora. Suas respostas continuam aqui — tente de novo.",
      );
      return;
    }
    if (data.status === "ok" || data.status === "submitted") {
      setPhase({ name: "done", context, provision: data.provision });
      return;
    }
    if (["not_found", "expired", "blocked"].includes(data.status)) {
      setPhase({ name: "terminal", kind: data.status as never });
      return;
    }
    setSubmitError("Não foi possível enviar agora. Tente novamente.");
  }, [context, sending, values, steps, files, token, email]);

  const goNext = useCallback(() => {
    if (phase.name !== "form" || sending) return;
    if (step === -1) {
      setDirection(1);
      setStep(0);
      return;
    }
    if (!currentStep) return;
    const { field } = currentStep;
    if (field.type === "file") {
      if (!files[field.id]) {
        setFieldError("Envie um arquivo para continuar.");
        return;
      }
    } else {
      const error = validateField(field, values[field.id] ?? "");
      if (error) {
        setFieldError(error);
        return;
      }
    }
    if (isLastStep) {
      submit();
      return;
    }
    setFieldError(null);
    setDirection(1);
    setStep((prev) => prev + 1);
  }, [phase.name, sending, step, currentStep, values, files, isLastStep, submit]);

  const goBack = useCallback(() => {
    if (step < 0 || sending) return;
    setFieldError(null);
    setSubmitError(null);
    setDirection(-1);
    setStep((prev) => prev - 1);
  }, [step, sending]);

  const goToStep = useCallback(
    (index: number) => {
      if (sending || index === step || index > maxNavigable) return;
      setFieldError(null);
      setSubmitError(null);
      setDirection(index > step ? 1 : -1);
      setStep(index);
      setNavOpen(false);
    },
    [sending, step, maxNavigable],
  );

  // Escolha auto-avança (350ms, como PerfilEmpresa) — exceto na última
  // pergunta, onde o envio fica no botão.
  const selectChoice = (field: FieldDef, opt: string) => {
    setValue(field, opt);
    if (!isLastStep) {
      window.setTimeout(() => {
        setDirection(1);
        setStep((prev) => prev + 1);
      }, 350);
    }
  };

  // Enter avança (textarea exige Ctrl/Cmd+Enter para não engolir quebras).
  // Esc fecha a gaveta; dentro da barra de navegação o Enter é do botão da
  // pergunta (senão o teclado pularia a pergunta em vez de ir até ela).
  useEffect(() => {
    if (phase.name !== "form") return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNavOpen(false);
        return;
      }
      if (e.key !== "Enter" || e.shiftKey || navOpen) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-onboarding-nav]")) return;
      if (target?.tagName === "TEXTAREA" && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      goNext();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [phase.name, goNext, navOpen]);

  // Mantém a pergunta atual à vista na barra lateral (IRON tem ~50 perguntas,
  // não cabem todas na tela). scrollIntoView não existe no jsdom.
  useEffect(() => {
    if (step < 0) return;
    document.querySelectorAll(`[data-nav-step="${step}"]`).forEach((el) => {
      (el as HTMLElement).scrollIntoView?.({ block: "nearest" });
    });
  }, [step, navOpen]);

  // Autofocus sincronizado com o fim do slide.
  useEffect(() => {
    if (!currentStep) return;
    const { field } = currentStep;
    if (["radio", "select", "dropdown", "file"].includes(field.type)) return;
    const t = window.setTimeout(() => {
      document.getElementById(`f-${field.id}`)?.focus();
    }, 350);
    return () => window.clearTimeout(t);
  }, [currentStep]);

  // Barra de navegação das perguntas (mesmo conteúdo na versão fixa e na
  // gaveta): seções → perguntas, com respondida (✓) / pendente (•).
  const renderNav = () => (
    <div data-onboarding-nav className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold uppercase tracking-widest text-white/60">
            {PRODUCT_TITLE[produto ?? ""] ?? "Onboarding"}
          </p>
          <p className="mt-1 text-sm font-semibold">
            {answeredCount} de {steps.length} respondidas
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNavOpen(false)}
          aria-label="Fechar navegação"
          className="rounded-lg p-1 text-white/60 transition-colors hover:bg-white/10 hover:text-white xl:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-white/40">
              {group.title}
            </p>
            {group.items.map(({ index, field }) => {
              const isCurrent = index === step;
              const isAnswered = answeredSteps[index];
              const reachable = index <= maxNavigable;
              return (
                <button
                  key={field.id}
                  type="button"
                  data-nav-step={index}
                  title={field.label}
                  disabled={!reachable}
                  aria-current={isCurrent ? "step" : undefined}
                  onClick={() => goToStep(index)}
                  className={`flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] leading-snug transition-colors ${
                    isCurrent
                      ? "bg-white/20 font-medium text-white"
                      : reachable
                        ? "text-white/70 hover:bg-white/10 hover:text-white"
                        : "cursor-not-allowed text-white/35"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      isAnswered
                        ? "border-emerald-400 bg-emerald-400/20 text-emerald-300"
                        : isCurrent
                          ? "border-white"
                          : "border-white/30"
                    }`}
                  >
                    {isAnswered ? (
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    ) : (
                      isCurrent && <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>
                  <span className="line-clamp-2">{field.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </div>
  );

  const renderQuestionInput = (field: FieldDef) => {
    if (field.type === "textarea") {
      return (
        <textarea
          id={`f-${field.id}`}
          value={values[field.id] ?? ""}
          placeholder={field.placeholder}
          onChange={(e) => setValue(field, e.target.value)}
          rows={4}
          className={`${INPUT_CLS} h-auto min-h-[120px] py-3 resize-none`}
        />
      );
    }
    if (field.type === "dropdown") {
      return (
        <select
          id={`f-${field.id}`}
          value={values[field.id] ?? ""}
          onChange={(e) => selectChoice(field, e.target.value)}
          className={`${INPUT_CLS} cursor-pointer [&>option]:text-neutral-900`}
        >
          <option value="" disabled>
            Selecione…
          </option>
          {(field.options ?? []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      );
    }
    if (field.type === "select" || field.type === "radio") {
      const options = field.options ?? [];
      return (
        <div
          className={
            options.length > 4 ? "grid gap-2 sm:grid-cols-2" : "grid gap-2"
          }
        >
          {options.map((opt) => {
            const selected = values[field.id] === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => selectChoice(field, opt)}
                className={`flex items-center gap-3 rounded-xl border-2 p-4 text-left transition-all active:scale-[0.98] ${
                  selected
                    ? "border-white bg-white/20"
                    : "border-white/25 bg-white/5 hover:border-white/60 hover:bg-white/10"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    selected ? "border-white" : "border-white/40"
                  }`}
                >
                  {selected && <span className="h-2.5 w-2.5 rounded-full bg-white" />}
                </span>
                <span className="text-sm font-medium">{opt}</span>
              </button>
            );
          })}
        </div>
      );
    }
    if (field.type === "file") {
      const selected = files[field.id];
      const pickFile = (file: File | undefined) => {
        if (!file) return;
        if (!file.type.startsWith("image/")) {
          setFieldError("Envie uma imagem (PNG ou JPG).");
          return;
        }
        setFiles((prev) => ({ ...prev, [field.id]: file }));
        setFieldError(null);
      };
      return (
        <div className="space-y-2">
          <div
            role="button"
            tabIndex={0}
            onClick={() => document.getElementById(`f-${field.id}`)?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors sm:p-10 ${
              dragOver
                ? "border-white bg-white/15"
                : "border-white/40 bg-white/5 hover:border-white/70 hover:bg-white/10"
            }`}
          >
            <ImagePlus className="h-8 w-8 text-white/70" />
            {selected ? (
              <span className="text-sm font-medium text-white">
                Selecionado: {selected.name}
              </span>
            ) : (
              <span className="text-sm text-white/80">
                Arraste sua imagem aqui ou{" "}
                <span className="underline">clique para escolher</span>
              </span>
            )}
            <span className="text-xs text-white/50">PNG ou JPG, até 10MB</span>
          </div>
          <input
            id={`f-${field.id}`}
            type="file"
            accept="image/*"
            onChange={(e) => pickFile(e.target.files?.[0])}
            className="sr-only"
          />
        </div>
      );
    }

    // Campos com formato usam input de texto com a máscara própria (um
    // type="number" nativo rejeitaria "20.000,00"); teclado numérico no
    // mobile via inputMode — exceto RG, que pode terminar em X.
    const numericModeFormats = ["cnpj", "cpf", "cep", "inteiro", "moeda"];
    const inputType = field.format
      ? field.format === "email"
        ? "email"
        : field.format === "phone"
          ? "tel"
          : "text"
      : field.type;
    const inputMode = field.format
      ? numericModeFormats.includes(field.format)
        ? ("numeric" as const)
        : field.format === "phone"
          ? ("tel" as const)
          : undefined
      : field.type === "number"
        ? ("numeric" as const)
        : undefined;
    const input = (
      <input
        id={`f-${field.id}`}
        type={inputType}
        inputMode={inputMode}
        value={values[field.id] ?? ""}
        placeholder={field.placeholder}
        onChange={(e) => setValue(field, e.target.value)}
        className={field.format === "moeda" ? `${INPUT_CLS} pl-12` : INPUT_CLS}
      />
    );
    if (field.format === "moeda") {
      return (
        <div className="relative">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/60">
            R$
          </span>
          {input}
        </div>
      );
    }
    return input;
  };

  const capa = produto ? CAPA_BY_PRODUCT[produto] : null;
  const isChoice =
    currentStep && ["select", "radio", "dropdown"].includes(currentStep.field.type);
  const showNav = phase.name === "form" && step >= 0 && steps.length > 0;

  return (
    // dvh: no celular, 100vh inclui a área da barra de URL recolhida e desloca
    // o conteúdo centrado; dvh acompanha o viewport visível.
    <div className="relative min-h-dvh overflow-hidden bg-neutral-950 text-white">
      {capa && (
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${capa})` }}
        />
      )}
      <div aria-hidden className="absolute inset-0 bg-black/45" />

      {/* Navegação das perguntas — fixa no canto superior esquerdo em telas
          largas; gaveta (botão "Perguntas" do cabeçalho) nas demais. */}
      {showNav && (
        <aside className="fixed left-0 top-0 z-20 hidden h-screen w-72 flex-col border-r border-white/15 bg-black/40 backdrop-blur-md xl:flex">
          {renderNav()}
        </aside>
      )}
      {showNav && navOpen && (
        <div className="fixed inset-0 z-30 xl:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setNavOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full w-[85vw] max-w-xs border-r border-white/15 bg-neutral-950/95 backdrop-blur-md">
            {renderNav()}
          </div>
        </div>
      )}

      <div
        className={`relative z-10 flex min-h-dvh flex-col ${
          showNav ? "xl:pl-72" : ""
        }`}
      >
        {/* Barra de progresso (só durante as perguntas) */}
        {phase.name === "form" && step >= 0 && (
          <header className="px-4 pt-5 sm:px-6 sm:pt-6">
            <div className="mx-auto w-full max-w-2xl">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs text-white/70">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNavOpen(true)}
                    aria-label="Abrir navegação das perguntas"
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-2 py-1 font-bold uppercase tracking-widest text-white/80 transition-colors hover:bg-white/20 xl:hidden"
                  >
                    <ListChecks className="h-3.5 w-3.5" />
                    Perguntas
                  </button>
                  <span className="truncate font-bold uppercase tracking-widest">
                    {PRODUCT_TITLE[produto ?? ""] ?? ""}
                  </span>
                </div>
                <span className="shrink-0">
                  {Math.min(step + 1, steps.length)} de {steps.length}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
                <motion.div
                  className="h-full rounded-full bg-white"
                  initial={false}
                  animate={{
                    width: `${steps.length ? ((step + 1) / steps.length) * 100 : 0}%`,
                  }}
                  transition={{ type: "spring", stiffness: 100, damping: 20 }}
                />
              </div>
            </div>
          </header>
        )}

        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
          <AnimatePresence mode="wait" custom={direction}>
            {/* ─── Desafio do e-mail ─────────────────────────────── */}
            {phase.name === "challenge" && (
              <motion.div
                key="challenge"
                variants={slideVariants}
                custom={direction}
                initial="enter"
                animate="center"
                exit="exit"
                transition={slideTransition}
                className={`${GLASS_CLS} w-full max-w-md space-y-5 p-6 sm:p-8`}
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-white/70">
                    <Lock className="h-4 w-4" />
                    <p className="text-[11px] font-bold uppercase tracking-widest">
                      Onboarding BRL Educação
                    </p>
                  </div>
                  <h1 className="text-2xl font-semibold tracking-tight">
                    Confirme seu e-mail
                  </h1>
                  <p className="text-sm text-white/70">
                    Por segurança, digite o e-mail em que você recebeu este link
                    para abrir o formulário.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="challenge-email" className="text-sm font-medium">
                    E-mail
                  </label>
                  <input
                    id="challenge-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && !phase.blocked && startChallenge()
                    }
                    placeholder="voce@empresa.com.br"
                    autoFocus
                    className={INPUT_CLS}
                  />
                </div>
                {phase.error && (
                  <p className="flex items-center gap-2 text-sm text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> {phase.error}
                  </p>
                )}
                <Button
                  className="w-full bg-white text-neutral-900 hover:bg-white/90"
                  size="lg"
                  onClick={startChallenge}
                  disabled={!!phase.blocked || !email.trim()}
                >
                  Acessar formulário
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </motion.div>
            )}

            {/* ─── Carregando ────────────────────────────────────── */}
            {phase.name === "loading" && (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <Loader2 className="h-8 w-8 animate-spin text-white/70" />
              </motion.div>
            )}

            {/* ─── Intro do produto ──────────────────────────────── */}
            {phase.name === "form" && step === -1 && (
              <motion.div
                key="intro"
                variants={slideVariants}
                custom={direction}
                initial="enter"
                animate="center"
                exit="exit"
                transition={slideTransition}
                className="w-full max-w-lg space-y-8 text-center"
              >
                <div className="space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-white/70">
                    Onboarding
                  </p>
                  <h1 className="text-3xl font-black leading-[1.1] tracking-tight sm:text-4xl">
                    {PRODUCT_TITLE[produto ?? ""] ?? "Onboarding"}
                  </h1>
                  <p className="text-base leading-relaxed text-white/80">
                    Bem-vindo(a)! Vamos preparar tudo para a sua chegada.
                    <br />
                    <span className="text-sm text-white/60">
                      São {steps.length} perguntas rápidas — uma de cada vez.
                    </span>
                  </p>
                </div>

                {lockedSummary.length > 0 && (
                  <div className={`${GLASS_CLS} space-y-3 p-5 text-left`}>
                    <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-white/60">
                      <Lock className="h-3.5 w-3.5" /> Dados do seu contrato
                    </p>
                    {lockedSummary.map(({ field, value }) => (
                      <div
                        key={field.id}
                        className="flex items-baseline justify-between gap-4 text-sm"
                      >
                        <span className="shrink-0 text-white/60">{field.label}</span>
                        <span className="min-w-0 break-words text-right font-medium">{value}</span>
                      </div>
                    ))}
                    <p className="text-xs text-white/50">
                      Preenchidos a partir do seu contrato. Se algo estiver
                      errado, fale com o nosso time.
                    </p>
                  </div>
                )}

                <div className="space-y-3">
                  <Button
                    size="lg"
                    onClick={goNext}
                    className="bg-white px-8 text-base text-neutral-900 hover:bg-white/90"
                  >
                    Começar
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                  <p className="hidden text-xs text-white/50 sm:block">
                    ou pressione{" "}
                    <kbd className="rounded bg-white/15 px-1.5 py-0.5">Enter ↵</kbd>
                  </p>
                </div>
              </motion.div>
            )}

            {/* ─── Perguntas, uma por tela ───────────────────────── */}
            {phase.name === "form" && currentStep && (
              <motion.div
                key={currentStep.field.id}
                variants={slideVariants}
                custom={direction}
                initial="enter"
                animate="center"
                exit="exit"
                transition={slideTransition}
                className="w-full max-w-2xl space-y-6"
              >
                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-white/60">
                    {currentStep.sectionTitle}
                  </p>
                  <label
                    htmlFor={`f-${currentStep.field.id}`}
                    className="block text-2xl font-semibold leading-snug sm:text-3xl"
                  >
                    {currentStep.field.label}
                  </label>
                  {currentStep.sectionDescription && (
                    <p className="text-sm text-white/60">
                      {currentStep.sectionDescription}
                    </p>
                  )}
                </div>

                {renderQuestionInput(currentStep.field)}

                {fieldError && (
                  <p className="flex items-center gap-2 text-sm text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> {fieldError}
                  </p>
                )}
                {submitError && isLastStep && (
                  <p className="flex items-center gap-2 text-sm text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" /> {submitError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    variant="ghost"
                    onClick={goBack}
                    disabled={sending}
                    className="text-white/70 hover:bg-white/10 hover:text-white"
                  >
                    <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
                  </Button>
                  <Button
                    size="lg"
                    onClick={goNext}
                    disabled={sending}
                    className="bg-white px-8 text-neutral-900 hover:bg-white/90"
                  >
                    {isLastStep ? (
                      sending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />{" "}
                          Enviando…
                        </>
                      ) : (
                        "Enviar respostas"
                      )
                    ) : (
                      <>
                        Continuar
                        <ArrowRight className="ml-2 h-4 w-4" />
                      </>
                    )}
                  </Button>
                  {!isChoice && (
                    <p className="hidden text-xs text-white/50 sm:block">
                      pressione{" "}
                      <kbd className="rounded bg-white/15 px-1.5 py-0.5">
                        {currentStep.field.type === "textarea"
                          ? "Ctrl + Enter ↵"
                          : "Enter ↵"}
                      </kbd>
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {/* ─── Enviado ───────────────────────────────────────── */}
            {phase.name === "done" && (
              <motion.div
                key="done"
                variants={slideVariants}
                custom={direction}
                initial="enter"
                animate="center"
                exit="exit"
                transition={slideTransition}
                className={`${GLASS_CLS} w-full max-w-md space-y-3 p-8 text-center sm:p-10`}
              >
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
                {phase.provision === "created" ? (
                  <>
                    <p className="text-lg font-semibold">
                      Você foi cadastrado na BRL Labs!
                    </p>
                    <p className="text-sm text-white/70">
                      Suas respostas foram enviadas e sua conta na plataforma
                      foi criada. Enviamos as credenciais de acesso, com uma
                      senha temporária, para o seu e-mail — troque a senha no
                      primeiro acesso.
                    </p>
                  </>
                ) : phase.provision === "attached" ? (
                  <>
                    <p className="text-lg font-semibold">
                      Acesso liberado na sua conta!
                    </p>
                    <p className="text-sm text-white/70">
                      Suas respostas foram enviadas e o novo programa já está
                      liberado na conta que você já tem na BRL Labs. Entre com
                      o seu e-mail e a senha de sempre — se não lembrar, use
                      "Esqueci minha senha" na tela de login.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-lg font-semibold">Respostas enviadas!</p>
                    <p className="text-sm text-white/70">
                      Obrigado — nosso time já recebeu suas informações e vai
                      preparar os próximos passos.
                    </p>
                  </>
                )}
              </motion.div>
            )}

            {/* ─── Terminais ─────────────────────────────────────── */}
            {phase.name === "terminal" && (
              <motion.div
                key={`terminal-${phase.kind}`}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`${GLASS_CLS} w-full max-w-md space-y-3 p-8 text-center sm:p-10`}
              >
                <AlertTriangle className="mx-auto h-10 w-10 text-amber-400" />
                <p className="text-lg font-semibold">
                  {TERMINAL_COPY[phase.kind].title}
                </p>
                <p className="text-sm text-white/70">
                  {TERMINAL_COPY[phase.kind].body}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default OnboardingFormPage;
