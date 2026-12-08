import { useSearchParams } from "react-router-dom";

export function natalAtivo(hoje: Date, search?: URLSearchParams | string | null): boolean {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const forcado = params?.get("natal");
  if (forcado === "1") return true;
  if (forcado === "0") return false;

  const mes = hoje.getMonth();
  const dia = hoje.getDate();
  if (mes === 10 || mes === 11) return true;
  return mes === 0 && dia <= 6;
}

export function prefereMenosMovimento(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useNatalAtivo(): boolean {
  const [searchParams] = useSearchParams();
  return natalAtivo(new Date(), searchParams);
}
