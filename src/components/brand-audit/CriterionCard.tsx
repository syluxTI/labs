import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { IndicatorSelector } from "./IndicatorSelector";
import { ClassificationBadge } from "./ClassificationBadge";
import { computeCriterionScore, CLASSIFICATION_TEXT } from "@/lib/brand-audit-scoring";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import type { BrandCriterion, IndicatorAnswers, IndicatorScore } from "@/types/brand-audit";

interface CriterionCardProps {
  criterion: BrandCriterion;
  answers: IndicatorAnswers;
  onAnswer: (indicatorId: string, value: IndicatorScore) => void;
}

export function CriterionCard({ criterion, answers, onAnswer }: CriterionCardProps) {
  const result = computeCriterionScore(criterion, answers);
  const answeredCount = criterion.indicators.filter((ind) => answers[ind.id] !== undefined).length;
  const hasAnswers = answeredCount > 0;
  const isComplete = answeredCount === 5;

  return (
    <Card className={cn(
      "transition-all duration-300",
      isComplete && "ring-1 ring-emerald-500/20",
    )}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h3 className="text-sm font-semibold">{criterion.name}</h3>
            <div className="flex items-center gap-1">
              {Array.from({ length: 5 }, (_, i) => (
                <div
                  key={i}
                  className={cn(
                    "w-1.5 h-1.5 rounded-full transition-colors duration-300",
                    i < answeredCount ? "bg-primary" : "bg-muted",
                  )}
                />
              ))}
            </div>
          </div>
          {hasAnswers && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-2"
            >
              <span className={cn("text-xl font-bold tabular-nums", CLASSIFICATION_TEXT[result.classification])}>
                {result.score}
              </span>
              <span className="text-xs text-muted-foreground font-medium">/10</span>
              <ClassificationBadge classification={result.classification} />
            </motion.div>
          )}
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Peso: {criterion.weight.toFixed(1)}% do total
        </p>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="divide-y divide-border/50">
          {criterion.indicators.map((indicator, i) => (
            <IndicatorSelector
              key={indicator.id}
              label={indicator.label}
              value={answers[indicator.id]}
              onChange={(val) => onAnswer(indicator.id, val)}
              index={i}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
