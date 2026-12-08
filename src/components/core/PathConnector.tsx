import { motion } from "framer-motion";

type Alignment = "left" | "center" | "right";

interface PathConnectorProps {
  from: Alignment;
  to: Alignment;
  completed: boolean;
  pilarColor: string; // e.g. "hsl(var(--pilar-estrategia))"
}

// Pre-mapped SVG quadratic bezier paths for each alignment transition.
// ViewBox is 0 0 100 100 — coordinates are percentages.
const PATHS: Record<string, string> = {
  "center-center": "M 50,0 Q 50,50 50,100",
  "center-right":  "M 50,0 Q 65,40 75,100",
  "center-left":   "M 50,0 Q 35,40 25,100",
  "right-center":  "M 75,0 Q 65,60 50,100",
  "right-right":   "M 75,0 Q 75,50 75,100",
  "right-left":    "M 75,0 Q 50,50 25,100",
  "left-center":   "M 25,0 Q 35,60 50,100",
  "left-left":     "M 25,0 Q 25,50 25,100",
  "left-right":    "M 25,0 Q 50,50 75,100",
};

export default function PathConnector({ from, to, completed, pilarColor }: PathConnectorProps) {
  const key = `${from}-${to}`;
  const d = PATHS[key] || PATHS["center-center"];

  return (
    <div className="w-full h-12 md:h-16 relative">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full"
      >
        {completed ? (
          <motion.path
            d={d}
            fill="none"
            stroke={pilarColor}
            strokeWidth={3}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            whileInView={{ pathLength: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        ) : (
          <path
            d={d}
            fill="none"
            stroke="hsl(var(--border))"
            strokeWidth={2}
            strokeDasharray="6 4"
            strokeLinecap="round"
            opacity={0.5}
          />
        )}
      </svg>
    </div>
  );
}
