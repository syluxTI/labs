import { useState, useMemo } from "react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { IndicatorSelector } from "./IndicatorSelector";
import { ClassificationBadge } from "./ClassificationBadge";
import { computeCriterionScore, computeDimensionScore, CLASSIFICATION_TEXT } from "@/lib/brand-audit-scoring";
import { ArrowLeft, ArrowRight, FileCheck, ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import type { BrandDimension, IndicatorAnswers, IndicatorScore, OverallResult } from "@/types/brand-audit";

interface BrandAuditAssessmentProps {
  dimensions: BrandDimension[];
  answers: IndicatorAnswers;
  result: OverallResult;
  onAnswer: (indicatorId: string, value: IndicatorScore) => void;
  onComplete: () => void;
  onBack: () => void;
}

interface FlatCriterion {
  dimensionIndex: number;
  dimensionName: string;
  criterionIndex: number;
  criterion: BrandDimension["criteria"][0];
  globalIndex: number;
}

export function BrandAuditAssessment({
  dimensions,
  answers,
  result,
  onAnswer,
  onComplete,
  onBack,
}: BrandAuditAssessmentProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Flatten all criteria across dimensions into a linear list
  const flatCriteria: FlatCriterion[] = useMemo(() => {
    const list: FlatCriterion[] = [];
    dimensions.forEach((dim, di) => {
      dim.criteria.forEach((criterion, ci) => {
        list.push({
          dimensionIndex: di,
          dimensionName: dim.name,
          criterionIndex: ci,
          criterion,
          globalIndex: list.length,
        });
      });
    });
    return list;
  }, [dimensions]);

  const totalCriteria = flatCriteria.length;
  const current = flatCriteria[currentIndex];
  const currentCriterionResult = computeCriterionScore(current.criterion, answers);
  const currentDimResult = computeDimensionScore(dimensions[current.dimensionIndex], answers);
  const answeredInCriterion = current.criterion.indicators.filter(
    (ind) => answers[ind.id] !== undefined,
  ).length;
  const criterionComplete = answeredInCriterion === 5;

  // Overall progress
  const pct = Math.round((result.totalIndicatorsAnswered / result.totalIndicators) * 100);

  const goNext = () => {
    if (currentIndex < totalCriteria - 1) {
      setDirection(1);
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const goPrev = () => {
    if (currentIndex > 0) {
      setDirection(-1);
      setCurrentIndex((prev) => prev - 1);
    } else {
      onBack();
    }
  };

  // Check if we're at the last criterion and all indicators are answered
  const isLast = currentIndex === totalCriteria - 1;

  // Build dimension progress sidebar data
  const dimensionProgress = useMemo(() => {
    let offset = 0;
    return dimensions.map((dim) => {
      const start = offset;
      const count = dim.criteria.length;
      offset += count;
      const answered = dim.criteria.reduce(
        (s, c) => s + c.indicators.filter((ind) => answers[ind.id] !== undefined).length,
        0,
      );
      const total = count * 5;
      return { name: dim.name, start, count, answered, total, complete: answered === total };
    });
  }, [dimensions, answers]);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Top progress bar */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-center gap-4">
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground font-medium">
                  Critério {currentIndex + 1} de {totalCriteria}
                </span>
                <span className="font-semibold tabular-nums">
                  {result.totalIndicatorsAnswered}/{result.totalIndicators} indicadores
                </span>
              </div>
              <Progress value={pct} className="h-2" />
            </div>
            <div className="text-right">
              <div className="text-xl font-bold tabular-nums">{pct}%</div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-5">
        {/* Dimension sidebar - desktop only */}
        <div className="hidden lg:block w-48 shrink-0 space-y-1">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Dimensões</p>
          {dimensionProgress.map((dp, di) => {
            const isActive = current.dimensionIndex === di;
            const dpPct = dp.total > 0 ? Math.round((dp.answered / dp.total) * 100) : 0;
            const isForward = dp.start > currentIndex;
            const locked = isForward && !criterionComplete;
            return (
              <button
                key={di}
                type="button"
                disabled={locked}
                onClick={() => {
                  if (locked) return;
                  setDirection(dp.start > currentIndex ? 1 : -1);
                  setCurrentIndex(dp.start);
                }}
                className={cn(
                  "w-full text-left px-3 py-2 rounded-lg text-xs transition-colors",
                  locked
                    ? "text-muted-foreground/40 cursor-not-allowed"
                    : isActive
                      ? "bg-primary/10 text-primary font-semibold"
                      : "text-muted-foreground hover:bg-muted/50",
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="truncate">{dp.name}</span>
                  <span className="tabular-nums shrink-0 ml-1">
                    {dp.complete ? (
                      <span className="text-[#686868]">OK</span>
                    ) : (
                      `${dpPct}%`
                    )}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* Dimension badge */}
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-md">
              {current.dimensionName}
            </span>
            <AnimatePresence>
              {currentDimResult.criteriaResults.some((cr) => cr.rawSum > 0) && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={cn("text-xs font-semibold tabular-nums", CLASSIFICATION_TEXT[currentDimResult.classification])}
                >
                  {currentDimResult.score.toFixed(1)}/10
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {/* Criterion card */}
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={current.criterion.id}
              custom={direction}
              initial={{ opacity: 0, x: direction * 40 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -40 }}
              transition={{ duration: 0.2 }}
            >
              <Card className={cn(
                "transition-all duration-300",
                criterionComplete && "ring-1 ring-[#686868]/20",
              )}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <h3 className="text-base font-semibold">{current.criterion.name}</h3>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }, (_, i) => (
                          <div
                            key={i}
                            className={cn(
                              "w-1.5 h-1.5 rounded-full transition-colors duration-300",
                              i < answeredInCriterion ? "bg-primary" : "bg-muted",
                            )}
                          />
                        ))}
                      </div>
                    </div>
                    {answeredInCriterion > 0 && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="flex items-center gap-2"
                      >
                        <span className={cn("text-xl font-bold tabular-nums", CLASSIFICATION_TEXT[currentCriterionResult.classification])}>
                          {currentCriterionResult.score}
                        </span>
                        <span className="text-xs text-muted-foreground font-medium">/10</span>
                        <ClassificationBadge classification={currentCriterionResult.classification} />
                      </motion.div>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Peso: {current.criterion.weight.toFixed(1)}% do total
                  </p>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="divide-y divide-border/50">
                    {current.criterion.indicators.map((indicator, i) => (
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
            </motion.div>
          </AnimatePresence>

          {/* Navigation */}
          <div className="flex items-center justify-between pt-5">
            <Button variant="ghost" onClick={goPrev} className="gap-2">
              {currentIndex === 0 ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ArrowLeft className="w-4 h-4" />
              )}
              {currentIndex === 0 ? "Voltar" : "Anterior"}
            </Button>

            <div className="flex items-center gap-2">
              {/* Quick criterion nav dots (mobile) */}
              <div className="flex items-center gap-0.5 lg:hidden">
                {flatCriteria.map((fc, i) => {
                  const allAnswered = fc.criterion.indicators.every(
                    (ind) => answers[ind.id] !== undefined,
                  );
                  const dotLocked = i > currentIndex && !criterionComplete;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={dotLocked}
                      onClick={() => {
                        if (dotLocked) return;
                        setDirection(i > currentIndex ? 1 : -1);
                        setCurrentIndex(i);
                      }}
                      className={cn(
                        "w-1.5 h-1.5 rounded-full transition-colors",
                        i === currentIndex
                          ? "bg-primary w-3"
                          : allAnswered
                            ? "bg-[#686868]"
                            : "bg-muted",
                      )}
                    />
                  );
                })}
              </div>
            </div>

            {isLast && result.isComplete ? (
              <Button onClick={onComplete} className="gap-2 shadow-lg shadow-primary/20">
                <FileCheck className="w-4 h-4" />
                Gerar Relatório
              </Button>
            ) : (
              <Button
                onClick={goNext}
                disabled={isLast || !criterionComplete}
                className="gap-2"
              >
                Próximo
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>

          {/* Criterion completion hint */}
          {!criterionComplete && !isLast && (
            <p className="text-xs text-center text-muted-foreground mt-3">
              Responda todos os {5 - answeredInCriterion} indicadores restantes para avançar.
            </p>
          )}

          {/* Final completion hint */}
          {isLast && !result.isComplete && (
            <p className="text-xs text-center text-muted-foreground mt-3">
              Complete todos os {result.totalIndicators} indicadores para gerar o relatório.
              Faltam {result.totalIndicators - result.totalIndicatorsAnswered}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
