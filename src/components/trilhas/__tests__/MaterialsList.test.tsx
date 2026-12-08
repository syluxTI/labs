import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import type { TrilhaMaterial } from "@/hooks/useTrilhas";

const mockDownload = vi.fn();
const mockToast = vi.fn();

vi.mock("@/lib/storage-course-materials", () => ({
  downloadCourseMaterial: (...args: any[]) => mockDownload(...args),
  VANGUARD_MATERIALS_BUCKET: "vanguard-course-materials",
  ACADEMIA_MATERIALS_BUCKET: "academia-materiais",
}));
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mockToast }),
}));

import { MaterialsList } from "../MaterialsList";

const material = (over: Partial<TrilhaMaterial> = {}): TrilhaMaterial => ({
  id: "m1",
  modulo_id: "mod1",
  aula_id: null,
  title: "E-book Marketing Digital — Módulo 3",
  file_path: "mod1/e-book-marketing-digital-modulo-3.pdf",
  file_name: "E-book Vanguard - Marketing - Módulo 3.pdf",
  file_size: 1994667,
  mime_type: "application/pdf",
  sort_order: 3,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  mockDownload.mockResolvedValue(true);
});

describe("MaterialsList", () => {
  it("renders nothing when there are no materials", () => {
    const { container } = render(<MaterialsList materiais={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders each material's title and a human-readable PDF size", () => {
    render(<MaterialsList materiais={[material()]} />);
    expect(screen.getByText("E-book Marketing Digital — Módulo 3")).toBeInTheDocument();
    // 1994667 bytes ≈ 1.9 MB
    expect(screen.getByText(/PDF · 1\.9 MB/)).toBeInTheDocument();
  });

  it("shows KB for small files and no size line when size is null", () => {
    render(
      <MaterialsList
        materiais={[
          material({ id: "s", title: "Small", file_size: 500_000 }),
          material({ id: "n", title: "Unknown", file_size: null }),
        ]}
      />,
    );
    expect(screen.getByText(/PDF · 488 KB/)).toBeInTheDocument();
    expect(screen.queryByText(/PDF · .*Unknown/)).not.toBeInTheDocument();
  });

  it("downloads the file (path + friendly name) when a row is clicked", async () => {
    render(<MaterialsList materiais={[material()]} />);
    fireEvent.click(screen.getByText("E-book Marketing Digital — Módulo 3"));
    await waitFor(() =>
      expect(mockDownload).toHaveBeenCalledWith(
        "mod1/e-book-marketing-digital-modulo-3.pdf",
        "E-book Vanguard - Marketing - Módulo 3.pdf",
        "vanguard-course-materials",
      ),
    );
    expect(mockToast).not.toHaveBeenCalled();
  });

  // O componente é compartilhado entre produtos, e cada um tem o seu bucket
  // privado. Sem o repasse, o material da Academia seria buscado no bucket do
  // Vanguard e o download falharia em silêncio (a função só retorna false).
  it("downloads from the bucket given by the caller", async () => {
    render(<MaterialsList materiais={[material()]} bucket="academia-materiais" />);
    fireEvent.click(screen.getByText("E-book Marketing Digital — Módulo 3"));
    await waitFor(() =>
      expect(mockDownload).toHaveBeenCalledWith(
        "mod1/e-book-marketing-digital-modulo-3.pdf",
        "E-book Vanguard - Marketing - Módulo 3.pdf",
        "academia-materiais",
      ),
    );
  });

  it("shows a destructive toast when the download fails", async () => {
    mockDownload.mockResolvedValue(false);
    render(<MaterialsList materiais={[material()]} />);
    fireEvent.click(screen.getByText("E-book Marketing Digital — Módulo 3"));
    await waitFor(() => expect(mockToast).toHaveBeenCalled());
    expect(mockToast.mock.calls[0][0]).toMatchObject({ variant: "destructive" });
  });

  it("uses a custom section title when provided", () => {
    render(<MaterialsList materiais={[material()]} title="Apostilas" />);
    expect(screen.getByText("Apostilas")).toBeInTheDocument();
  });
});
