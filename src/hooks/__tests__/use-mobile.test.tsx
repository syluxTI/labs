import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useIsMobile } from "../use-mobile";

describe("useIsMobile", () => {
  let addEventListenerSpy: ReturnType<typeof vi.fn>;
  let removeEventListenerSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    addEventListenerSpy = vi.fn();
    removeEventListenerSpy = vi.fn();

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: false,
        media: "",
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: addEventListenerSpy,
        removeEventListener: removeEventListenerSpy,
        dispatchEvent: vi.fn(),
      }),
    });
  });

  it("returns false for desktop width (>= 768)", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 1024 });

    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it("returns true for mobile width (< 768)", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 375 });

    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it("returns false at exactly 768px (not mobile)", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 768 });

    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it("returns true at 767px (mobile boundary)", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 767 });

    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it("registers a change event listener on matchMedia", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 1024 });

    renderHook(() => useIsMobile());
    expect(addEventListenerSpy).toHaveBeenCalledWith("change", expect.any(Function));
  });

  it("cleans up the event listener on unmount", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 1024 });

    const { unmount } = renderHook(() => useIsMobile());
    unmount();
    expect(removeEventListenerSpy).toHaveBeenCalledWith("change", expect.any(Function));
  });

  it("responds to matchMedia change events", () => {
    Object.defineProperty(window, "innerWidth", { writable: true, value: 1024 });

    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    // Simulate resize to mobile
    const changeHandler = addEventListenerSpy.mock.calls[0][1];
    act(() => {
      Object.defineProperty(window, "innerWidth", { writable: true, value: 375 });
      changeHandler();
    });

    expect(result.current).toBe(true);
  });
});
