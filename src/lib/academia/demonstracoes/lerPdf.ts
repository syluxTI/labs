import { extraiPaginas } from "./importaDre";

export async function lerPdf(arquivo: File) {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return extraiPaginas(pdfjs, new Uint8Array(await arquivo.arrayBuffer()));
}
