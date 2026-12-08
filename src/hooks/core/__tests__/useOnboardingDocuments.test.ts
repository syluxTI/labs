import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// `vi.hoisted` lets us define mock functions referenced inside `vi.mock`
// factory bodies (which Vitest hoists to the top of the file).
const { getCoreDocumentSignedUrlMock } = vi.hoisted(() => ({
  getCoreDocumentSignedUrlMock: vi.fn(),
}));

vi.mock("@/lib/core-document-upload", () => ({
  buildOnboardingDocumentPath: vi.fn(),
  deleteCoreFile: vi.fn(),
  getCoreDocumentSignedUrl: getCoreDocumentSignedUrlMock,
  uploadCoreFile: vi.fn(),
}));

// Avoid pulling in the full Supabase client / React Query setup in this unit
// test — we only import the pure `openOnboardingDocument` function.
vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: {},
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ user: null }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import {
  isEvaluated,
  isNotAvailableMarker,
  openOnboardingDocument,
  splitSlotDocuments,
} from "../useOnboardingDocuments";
import type { OnboardingDocument } from "../useOnboardingDocuments";

function fakeDoc(overrides: Partial<OnboardingDocument> = {}): OnboardingDocument {
  return {
    id: "doc-1",
    engagement_id: "eng-1",
    cycle_id: null,
    slot: "dre",
    file_path: "user-1/eng-1/documentos/dre-123-test.pdf",
    file_name: "test.pdf",
    mime_type: "application/pdf",
    size_bytes: 1024,
    notes: null,
    uploaded_by: "user-1",
    uploaded_at: "2026-05-19T00:00:00Z",
    created_at: "2026-05-19T00:00:00Z",
    updated_at: "2026-05-19T00:00:00Z",
    ...overrides,
  } as OnboardingDocument;
}

describe("openOnboardingDocument", () => {
  const originalWindowOpen = window.open;
  const originalFetch = global.fetch;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  let windowOpenMock: ReturnType<typeof vi.fn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let anchorClickMock: ReturnType<typeof vi.fn>;
  let lastAnchor: HTMLAnchorElement | null;

  beforeEach(() => {
    windowOpenMock = vi.fn();
    (window as unknown as { open: typeof window.open }).open =
      windowOpenMock as unknown as typeof window.open;

    fetchMock = vi.fn();
    global.fetch = fetchMock as unknown as typeof global.fetch;

    URL.createObjectURL = vi.fn(() => "blob:mock");
    URL.revokeObjectURL = vi.fn();

    // Capture the anchor element created for the download so we can assert
    // its `download` attribute is set to the human-friendly file name and
    // that `click()` was fired exactly once.
    anchorClickMock = vi.fn();
    lastAnchor = null;
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(
      ((tag: string) => {
        const el = origCreate(tag);
        if (tag === "a") {
          (el as HTMLAnchorElement).click = anchorClickMock;
          lastAnchor = el as HTMLAnchorElement;
        }
        return el;
      }) as typeof document.createElement,
    );

    getCoreDocumentSignedUrlMock.mockReset();
  });

  afterEach(() => {
    (window as unknown as { open: typeof window.open }).open = originalWindowOpen;
    global.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it("downloads as a blob with the original file name (no raw Supabase URL exposed)", async () => {
    getCoreDocumentSignedUrlMock.mockResolvedValueOnce(
      "https://blrufsaciiefiujeeifn.supabase.co/storage/v1/object/sign/core-documents/abc",
    );
    fetchMock.mockResolvedValueOnce({
      ok: true,
      blob: () => Promise.resolve(new Blob(["%PDF-1.4"], { type: "application/pdf" })),
    });

    const onError = vi.fn();
    await openOnboardingDocument(fakeDoc({ file_name: "DRE simplificado.pdf" }), onError);

    expect(getCoreDocumentSignedUrlMock).toHaveBeenCalledWith(
      "user-1/eng-1/documentos/dre-123-test.pdf",
      60,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(lastAnchor).not.toBeNull();
    expect(lastAnchor?.href).toBe("blob:mock");
    expect(lastAnchor?.download).toBe("DRE simplificado.pdf");
    expect(anchorClickMock).toHaveBeenCalledTimes(1);
    expect(windowOpenMock).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("falls back to window.open when the blob fetch fails (CORS/network)", async () => {
    getCoreDocumentSignedUrlMock.mockResolvedValueOnce(
      "https://signed.example/test.pdf",
    );
    fetchMock.mockRejectedValueOnce(new Error("CORS"));

    const onError = vi.fn();
    await openOnboardingDocument(fakeDoc(), onError);

    expect(windowOpenMock).toHaveBeenCalledWith(
      "https://signed.example/test.pdf",
      "_blank",
      "noopener,noreferrer",
    );
    expect(onError).not.toHaveBeenCalled();
  });

  it("invokes onError when the signed URL is null (storage object missing)", async () => {
    getCoreDocumentSignedUrlMock.mockResolvedValueOnce(null);

    const onError = vi.fn();
    await openOnboardingDocument(fakeDoc(), onError);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(windowOpenMock).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toMatch(/não foi possível abrir/i);
  });

  it("invokes onError with the thrown message when getCoreDocumentSignedUrl rejects", async () => {
    getCoreDocumentSignedUrlMock.mockRejectedValueOnce(
      new Error("network down"),
    );

    const onError = vi.fn();
    await openOnboardingDocument(fakeDoc(), onError);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(windowOpenMock).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/network down/));
  });

  it("does not throw when no onError callback is supplied and the file is missing", async () => {
    getCoreDocumentSignedUrlMock.mockResolvedValueOnce(null);
    await expect(openOnboardingDocument(fakeDoc())).resolves.toBeUndefined();
    expect(windowOpenMock).not.toHaveBeenCalled();
  });

  it("is a no-op for a 'não possui' marker (no file to open)", async () => {
    const onError = vi.fn();
    await openOnboardingDocument(
      fakeDoc({
        file_path: null,
        file_name: null,
        analysis_status: "not_available",
      }),
      onError,
    );

    expect(getCoreDocumentSignedUrlMock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(windowOpenMock).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

// BRL-314 — helpers do marker "não possui".

describe("isEvaluated", () => {
  it("approved and rejected are both finished evaluations", () => {
    expect(isEvaluated({ analysis_status: "approved" })).toBe(true);
    expect(isEvaluated({ analysis_status: "rejected" })).toBe(true);
  });

  it("anything else still awaits the consultant's decision", () => {
    for (const status of ["pending", "analyzing", "analyzed", "failed", "skipped"]) {
      expect(isEvaluated({ analysis_status: status })).toBe(false);
    }
  });
});

describe("isNotAvailableMarker", () => {
  it("matches only analysis_status='not_available'", () => {
    expect(isNotAvailableMarker({ analysis_status: "not_available" })).toBe(true);
    expect(isNotAvailableMarker({ analysis_status: "pending" })).toBe(false);
    expect(isNotAvailableMarker({})).toBe(false);
  });
});

describe("splitSlotDocuments", () => {
  it("separates real files from the marker", () => {
    const file1 = fakeDoc({ id: "f1", analysis_status: "pending" });
    const file2 = fakeDoc({ id: "f2", analysis_status: "approved" });
    const marker = fakeDoc({
      id: "m1",
      file_path: null,
      file_name: null,
      analysis_status: "not_available",
    });

    const result = splitSlotDocuments([file1, marker, file2]);

    expect(result.files.map((d) => d.id)).toEqual(["f1", "f2"]);
    expect(result.marker?.id).toBe("m1");
  });

  it("returns marker=null when the slot has no marker", () => {
    const result = splitSlotDocuments([fakeDoc({ analysis_status: "pending" })]);
    expect(result.marker).toBeNull();
    expect(result.files).toHaveLength(1);
  });

  it("handles an empty slot", () => {
    expect(splitSlotDocuments([])).toEqual({ files: [], marker: null });
  });
});
