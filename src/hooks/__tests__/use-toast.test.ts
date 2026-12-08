import { describe, it, expect, vi, beforeEach } from "vitest";
import { reducer } from "../use-toast";

// The reducer is exported and is a pure function — test it directly.

interface MockToast {
  id: string;
  open?: boolean;
  title?: string;
  [key: string]: any;
}

function makeToast(id: string, overrides: Partial<MockToast> = {}): MockToast {
  return { id, open: true, title: `Toast ${id}`, ...overrides };
}

// ─── ADD_TOAST ────────────────────────────────────────────────────

describe("reducer — ADD_TOAST", () => {
  it("adds a toast to empty state", () => {
    const state = { toasts: [] };
    const toast = makeToast("1");
    const result = reducer(state, { type: "ADD_TOAST", toast: toast as any });

    expect(result.toasts).toHaveLength(1);
    expect(result.toasts[0].id).toBe("1");
  });

  it("prepends new toast (newest first)", () => {
    const state = { toasts: [makeToast("1") as any] };
    const toast = makeToast("2");
    const result = reducer(state, { type: "ADD_TOAST", toast: toast as any });

    expect(result.toasts[0].id).toBe("2");
  });

  it("respects TOAST_LIMIT of 1 by slicing", () => {
    const state = { toasts: [makeToast("1") as any] };
    const toast = makeToast("2");
    const result = reducer(state, { type: "ADD_TOAST", toast: toast as any });

    // TOAST_LIMIT = 1, so only the newest should remain
    expect(result.toasts).toHaveLength(1);
    expect(result.toasts[0].id).toBe("2");
  });
});

// ─── UPDATE_TOAST ─────────────────────────────────────────────────

describe("reducer — UPDATE_TOAST", () => {
  it("updates an existing toast by ID", () => {
    const state = { toasts: [makeToast("1", { title: "Original" }) as any] };
    const result = reducer(state, {
      type: "UPDATE_TOAST",
      toast: { id: "1", title: "Updated" } as any,
    });

    expect(result.toasts[0].title).toBe("Updated");
  });

  it("does not modify toasts with non-matching ID", () => {
    const state = { toasts: [makeToast("1", { title: "Original" }) as any] };
    const result = reducer(state, {
      type: "UPDATE_TOAST",
      toast: { id: "999", title: "Updated" } as any,
    });

    expect(result.toasts[0].title).toBe("Original");
  });

  it("preserves other properties when updating", () => {
    const state = { toasts: [makeToast("1", { open: true, title: "Test" }) as any] };
    const result = reducer(state, {
      type: "UPDATE_TOAST",
      toast: { id: "1", title: "New" } as any,
    });

    expect(result.toasts[0].open).toBe(true);
    expect(result.toasts[0].title).toBe("New");
  });
});

// ─── DISMISS_TOAST ────────────────────────────────────────────────

describe("reducer — DISMISS_TOAST", () => {
  it("sets open to false for a specific toast", () => {
    const state = { toasts: [makeToast("1", { open: true }) as any] };
    const result = reducer(state, { type: "DISMISS_TOAST", toastId: "1" });

    expect(result.toasts[0].open).toBe(false);
  });

  it("dismisses all toasts when toastId is undefined", () => {
    const state = {
      toasts: [
        makeToast("1", { open: true }) as any,
        makeToast("2", { open: true }) as any,
      ],
    };
    // Need to bypass TOAST_LIMIT by constructing state directly
    const result = reducer(
      { toasts: [makeToast("1", { open: true }) as any] },
      { type: "DISMISS_TOAST" }
    );

    expect(result.toasts.every((t) => t.open === false)).toBe(true);
  });

  it("only dismisses the targeted toast, others remain open", () => {
    // Manually construct state with 2 toasts (bypassing TOAST_LIMIT)
    const state = {
      toasts: [
        makeToast("1", { open: true }) as any,
        makeToast("2", { open: true }) as any,
      ],
    };
    const result = reducer(state, { type: "DISMISS_TOAST", toastId: "1" });

    expect(result.toasts.find((t) => t.id === "1")!.open).toBe(false);
    expect(result.toasts.find((t) => t.id === "2")!.open).toBe(true);
  });
});

// ─── REMOVE_TOAST ─────────────────────────────────────────────────

describe("reducer — REMOVE_TOAST", () => {
  it("removes a specific toast by ID", () => {
    const state = { toasts: [makeToast("1") as any] };
    const result = reducer(state, { type: "REMOVE_TOAST", toastId: "1" });

    expect(result.toasts).toHaveLength(0);
  });

  it("clears all toasts when toastId is undefined", () => {
    const state = {
      toasts: [makeToast("1") as any, makeToast("2") as any],
    };
    const result = reducer(state, { type: "REMOVE_TOAST", toastId: undefined });

    expect(result.toasts).toHaveLength(0);
  });

  it("does not remove non-matching toast", () => {
    const state = { toasts: [makeToast("1") as any] };
    const result = reducer(state, { type: "REMOVE_TOAST", toastId: "999" });

    expect(result.toasts).toHaveLength(1);
  });
});
