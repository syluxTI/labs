import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockCreateSignedUrl = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    storage: {
      from: () => ({ createSignedUrl: (...args: any[]) => mockCreateSignedUrl(...args) }),
    },
  },
}));

import { extractPath, downloadCourseMaterial } from "@/lib/storage-course-materials";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("extractPath", () => {
  it("returns a plain storage path unchanged", () => {
    expect(extractPath("mod-id/ebook.pdf")).toBe("mod-id/ebook.pdf");
  });

  it("recovers and decodes the path from a full signed URL", () => {
    const url =
      "https://blrufsaciiefiujeeifn.supabase.co/storage/v1/object/sign/vanguard-course-materials/mod-id/file%20name.pdf?token=abc";
    expect(extractPath(url)).toBe("mod-id/file name.pdf");
  });

  it("returns the value as-is for an http URL that isn't a sign URL for this bucket", () => {
    const url = "https://example.com/some/other/path.pdf";
    expect(extractPath(url)).toBe(url);
  });
});

describe("downloadCourseMaterial", () => {
  let createdAnchor: HTMLAnchorElement | null;
  let clickSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    createdAnchor = null;
    clickSpy = vi.fn();
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: any) => {
      const el = realCreate(tag);
      if (tag === "a") {
        createdAnchor = el as HTMLAnchorElement;
        (el as HTMLAnchorElement).click = clickSpy;
      }
      return el;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a signed URL with a Content-Disposition download name and clicks an anchor", async () => {
    mockCreateSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed.example/x" }, error: null });

    const ok = await downloadCourseMaterial("mod-id/ebook.pdf", "Meu Ebook.pdf");

    expect(ok).toBe(true);
    expect(mockCreateSignedUrl).toHaveBeenCalledWith("mod-id/ebook.pdf", 3600, { download: "Meu Ebook.pdf" });
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(createdAnchor?.href).toBe("https://signed.example/x");
    expect(createdAnchor?.download).toBe("Meu Ebook.pdf");
  });

  it("falls back to the path basename when no fileName is given", async () => {
    mockCreateSignedUrl.mockResolvedValue({ data: { signedUrl: "https://signed.example/x" }, error: null });

    await downloadCourseMaterial("mod-id/ebook.pdf");

    expect(mockCreateSignedUrl).toHaveBeenCalledWith("mod-id/ebook.pdf", 3600, { download: "ebook.pdf" });
  });

  it("returns false and does not click when signing fails", async () => {
    mockCreateSignedUrl.mockResolvedValue({ data: null, error: { message: "denied" } });

    const ok = await downloadCourseMaterial("mod-id/ebook.pdf", "x.pdf");

    expect(ok).toBe(false);
    expect(clickSpy).not.toHaveBeenCalled();
  });
});
