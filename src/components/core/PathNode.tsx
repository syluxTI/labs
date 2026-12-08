import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import {
  Check, Lock, Star, Target, BarChart3, LayoutGrid, Flag,
  Heart, UserPlus, Compass, MessageCircle, TrendingUp,
  Wallet, Calculator, PieChart,
  Filter, Search, Handshake, ShieldCheck,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Pulse } from "@/components/ui/animations";
import type { PathNode as PathNodeType } from "@/data/core/types";

type Alignment = "left" | "center" | "right";

interface PathNodeProps {
  node: PathNodeType;
  alignment: Alignment;
  pilarColor: string;
  delay?: number;
}

const ICON_MAP: Record<string, LucideIcon> = {
  target: Target,
  "bar-chart-3": BarChart3,
  "layout-grid": LayoutGrid,
  flag: Flag,
  heart: Heart,
  "user-plus": UserPlus,
  compass: Compass,
  "message-circle": MessageCircle,
  "trending-up": TrendingUp,
  wallet: Wallet,
  calculator: Calculator,
  "pie-chart": PieChart,
  filter: Filter,
  search: Search,
  handshake: Handshake,
  "shield-check": ShieldCheck,
};

function getIcon(name: string): LucideIcon {
  return ICON_MAP[name] || Star;
}

const alignmentClasses: Record<Alignment, string> = {
  left: "self-start ml-8 md:ml-16",
  center: "self-center",
  right: "self-end mr-8 md:mr-16",
};

export default function PathNode({ node, alignment, pilarColor, delay = 0 }: PathNodeProps) {
  const Icon = getIcon(node.icon);
  const isCompleted = node.status === "completed";
  const isCurrent = node.status === "current";
  const isLocked = node.status === "locked";

  const nodeCircle = (
    <motion.div
      className={`
        relative rounded-full flex items-center justify-center cursor-pointer
        transition-shadow duration-300
        ${isCompleted ? "w-14 h-14 md:w-16 md:h-16" : ""}
        ${isCurrent ? "w-16 h-16 md:w-20 md:h-20" : ""}
        ${isLocked ? "w-14 h-14 md:w-16 md:h-16 opacity-50" : ""}
      `}
      style={{
        backgroundColor: isCompleted
          ? pilarColor
          : isCurrent
            ? "hsl(var(--background))"
            : "hsl(var(--muted))",
        border: isCurrent ? `3px solid ${pilarColor}` : "none",
        boxShadow: isCurrent ? `0 0 20px ${pilarColor}40, 0 0 40px ${pilarColor}20` : "none",
      }}
      initial={{ opacity: 0, scale: 0.5 }}
      whileInView={{ opacity: isLocked ? 0.5 : 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ delay, type: "spring", stiffness: 300, damping: 20 }}
      whileHover={!isLocked ? { scale: 1.1 } : undefined}
      whileTap={!isLocked ? { scale: 0.95 } : undefined}
    >
      {isCompleted && <Check className="w-6 h-6 md:w-7 md:h-7 text-white" strokeWidth={3} />}
      {isCurrent && <Icon className="w-7 h-7 md:w-8 md:h-8" style={{ color: pilarColor }} />}
      {isLocked && <Lock className="w-5 h-5 md:w-6 md:h-6 text-muted-foreground" />}
    </motion.div>
  );

  return (
    <div className={`flex flex-col items-center ${alignmentClasses[alignment]}`}>
      <Popover>
        <PopoverTrigger asChild>
          {isCurrent ? <Pulse>{nodeCircle}</Pulse> : nodeCircle}
        </PopoverTrigger>
        <PopoverContent
          side="right"
          align="center"
          sideOffset={12}
          className="w-64 p-4"
          avoidCollisions
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Icon className="w-5 h-5" style={{ color: pilarColor }} />
              <h4 className="font-semibold text-sm">{node.title}</h4>
            </div>
            <p className="text-xs text-muted-foreground">{node.description}</p>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                {node.xp && (
                  <span className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-500" />
                    {node.xp} XP
                  </span>
                )}
                {node.durationMinutes && <span>{node.durationMinutes} min</span>}
              </div>
              {isCompleted && (
                <Badge variant="secondary" className="text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                  Concluído
                </Badge>
              )}
              {isCurrent && (
                <Button size="sm" className="h-7 text-xs" style={{ backgroundColor: pilarColor }}>
                  Iniciar
                </Button>
              )}
              {isLocked && (
                <Badge variant="outline" className="text-xs text-muted-foreground">
                  Bloqueado
                </Badge>
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {/* Node title below the circle */}
      <motion.span
        className={`mt-2 text-xs font-medium text-center max-w-[100px] leading-tight
          ${isLocked ? "text-muted-foreground/50" : "text-foreground"}
        `}
        initial={{ opacity: 0 }}
        whileInView={{ opacity: isLocked ? 0.4 : 1 }}
        viewport={{ once: true }}
        transition={{ delay: delay + 0.1 }}
      >
        {node.title}
      </motion.span>
    </div>
  );
}
