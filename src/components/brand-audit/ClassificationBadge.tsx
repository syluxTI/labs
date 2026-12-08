import type { BrandClassification } from "@/types/brand-audit";
import { CLASSIFICATION_LABELS } from "@/lib/brand-audit-scoring";
import { cn } from "@/lib/utils";

interface ClassificationBadgeProps {
  classification: BrandClassification;
  size?: "sm" | "md" | "lg";
}

const variants: Record<BrandClassification, string> = {
  OK: "bg-[#686868]/15 text-[#686868] ring-[#686868]/20",
  BRAND_UPDATE: "bg-[#686868]/15 text-[#686868] ring-[#686868]/20",
  REBRANDING: "bg-[#93000E]/15 text-[#93000E] ring-[#93000E]/20",
};

const sizes = {
  sm: "text-[10px] px-2 py-0.5",
  md: "text-xs px-3 py-1",
  lg: "text-sm px-4 py-1.5",
};

export function ClassificationBadge({ classification, size = "sm" }: ClassificationBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center font-semibold rounded-full ring-1 ring-inset tracking-wide uppercase",
        variants[classification],
        sizes[size],
      )}
    >
      {CLASSIFICATION_LABELS[classification]}
    </span>
  );
}
