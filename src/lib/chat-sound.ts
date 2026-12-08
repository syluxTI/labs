/**
 * BRL-348 — som curto de notificação do chat do CORE.
 *
 * Gerado via Web Audio (sem asset). Best-effort: se o browser bloquear áudio
 * antes de qualquer interação do usuário na página, cai no catch silenciosamente
 * (o AudioContext é retomado na primeira chamada após uma interação).
 */
let sharedAudioCtx: AudioContext | null = null;

export function playChatPing() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    // Dois "blips" curtos (E5 -> A5), estilo notificação.
    [
      { freq: 660, at: 0 },
      { freq: 880, at: 0.12 },
    ].forEach(({ freq, at }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(0.18, now + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.11);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + at);
      osc.stop(now + at + 0.12);
    });
  } catch {
    // áudio bloqueado / indisponível — ignora
  }
}
