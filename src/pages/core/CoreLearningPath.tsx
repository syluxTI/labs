import { ArrowLeft, Flame } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PageTransition } from "@/components/ui/animations";
import LearningPath from "@/components/core/LearningPath";
import { coreSections } from "@/data/core/mock-data";

export default function CoreLearningPath() {
  const navigate = useNavigate();

  const totalNodes = coreSections.reduce((sum, s) => sum + s.nodes.length, 0);
  const completedNodes = coreSections.reduce(
    (sum, s) => sum + s.nodes.filter((n) => n.status === "completed").length,
    0
  );
  const totalXp = coreSections.reduce(
    (sum, s) =>
      sum +
      s.nodes
        .filter((n) => n.status === "completed")
        .reduce((xp, n) => xp + (n.xp || 0), 0),
    0
  );
  const progressPercent = Math.round((completedNodes / totalNodes) * 100);

  return (
    <PageTransition className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="max-w-md mx-auto px-4 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={() => navigate("/select-product")}
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-1">
              <h1 className="text-lg font-bold">Core</h1>
              <div className="flex items-center gap-1.5 text-sm text-amber-600 dark:text-amber-400">
                <Flame className="w-4 h-4" />
                <span className="font-semibold">{totalXp} XP</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Progress value={progressPercent} className="h-2 flex-1" />
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {completedNodes}/{totalNodes}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Path */}
      <main className="py-6 pb-16">
        <LearningPath />
      </main>
    </PageTransition>
  );
}
