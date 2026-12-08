import { cn } from "@/lib/utils";
import { Check, Lock } from "lucide-react";

interface JourneyTimelineProps {
  currentStep: number;
}

const steps = [
  { id: 1, title: "Onboarding" },
  { id: 2, title: "Insight 360°" },
  { id: 3, title: "Devolutiva" },
  { id: 4, title: "Planejamento" },
  { id: 5, title: "Trilhas" },
  { id: 6, title: "Consultorias" },
  { id: 7, title: "Avaliação" },
];

export function JourneyTimeline({ currentStep }: JourneyTimelineProps) {
  return (
    <div className="relative">
      {/* Progress Line */}
      <div className="absolute top-4 left-0 right-0 h-px bg-border">
        <div 
          className="h-full bg-primary transition-all duration-500"
          style={{ width: `${((currentStep - 1) / (steps.length - 1)) * 100}%` }}
        />
      </div>

      {/* Steps */}
      <div className="relative flex justify-between">
        {steps.map((step) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          const isLocked = step.id > currentStep;

          return (
            <div key={step.id} className="flex flex-col items-center">
              <div
                className={cn(
                  "w-8 h-8 rounded-full flex items-center justify-center border transition-colors z-10",
                  isCompleted && "bg-foreground border-foreground",
                  isCurrent && "bg-primary border-primary",
                  isLocked && "bg-background border-border"
                )}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4 text-background" />
                ) : isLocked ? (
                  <Lock className="w-3 h-3 text-muted-foreground" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-primary-foreground" />
                )}
              </div>
              <span
                className={cn(
                  "mt-3 text-xs font-medium text-center max-w-[70px]",
                  isCompleted && "text-foreground",
                  isCurrent && "text-primary",
                  isLocked && "text-muted-foreground"
                )}
              >
                {step.title}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
