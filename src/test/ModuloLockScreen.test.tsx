import { describe, it, expect } from "vitest";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";

// @ts-ignore - testing library types
import { render } from "@testing-library/react";

describe("ModuloLockScreen", () => {
  it("renders lock message", () => {
    const { getByText } = render(<ModuloLockScreen />);
    expect(getByText("Módulo bloqueado")).toBeInTheDocument();
  });

  it("renders explanation text", () => {
    const { container } = render(<ModuloLockScreen />);
    expect(container.textContent).toContain("será liberado após a devolutiva");
  });
});
