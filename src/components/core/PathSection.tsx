import { motion } from "framer-motion";
import { Trophy } from "lucide-react";
import PathNode from "./PathNode";
import PathConnector from "./PathConnector";
import type { PathSection as PathSectionType } from "@/data/core/types";

type Alignment = "left" | "center" | "right";

interface PathSectionProps {
  section: PathSectionType;
  globalStartIndex: number; // For continuous zigzag across sections
}

const ZIGZAG_PATTERN: Alignment[] = ["center", "right", "center", "left"];

function getAlignment(globalIndex: number): Alignment {
  return ZIGZAG_PATTERN[globalIndex % ZIGZAG_PATTERN.length];
}

export default function PathSection({ section, globalStartIndex }: PathSectionProps) {
  const pilarColor = `hsl(var(--pilar-${section.pilar}))`;
  const completedCount = section.nodes.filter((n) => n.status === "completed").length;
  const totalCount = section.nodes.length;

  return (
    <div className="w-full space-y-2">
      {/* Section banner */}
      <motion.div
        className="w-full rounded-2xl px-5 py-4 flex items-center gap-3"
        style={{ backgroundColor: pilarColor }}
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      >
        <Trophy className="w-6 h-6 text-white/90 shrink-0" />
        <div className="flex-1 min-w-0">
          <h3 className="text-white font-bold text-sm md:text-base truncate">
            {section.title}
          </h3>
          <p className="text-white/70 text-xs">
            {completedCount}/{totalCount} concluídos
          </p>
        </div>
      </motion.div>

      {/* Nodes with connectors */}
      <div className="flex flex-col items-center py-4">
        {section.nodes.map((node, i) => {
          const globalIndex = globalStartIndex + i;
          const alignment = getAlignment(globalIndex);
          const nextAlignment =
            i < section.nodes.length - 1
              ? getAlignment(globalIndex + 1)
              : undefined;

          const isConnectorCompleted =
            node.status === "completed" &&
            i < section.nodes.length - 1 &&
            (section.nodes[i + 1].status === "completed" ||
              section.nodes[i + 1].status === "current");

          return (
            <div key={node.id} className="w-full flex flex-col items-center">
              <PathNode
                node={node}
                alignment={alignment}
                pilarColor={pilarColor}
                delay={i * 0.08}
              />
              {nextAlignment && (
                <PathConnector
                  from={alignment}
                  to={nextAlignment}
                  completed={isConnectorCompleted}
                  pilarColor={pilarColor}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
