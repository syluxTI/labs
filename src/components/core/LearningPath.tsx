import PathSection from "./PathSection";
import { coreSections } from "@/data/core/mock-data";

export default function LearningPath() {
  // Track cumulative node count for continuous zigzag across sections
  let globalIndex = 0;

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto space-y-6 px-4">
      {coreSections.map((section) => {
        const startIndex = globalIndex;
        globalIndex += section.nodes.length;
        return (
          <PathSection
            key={section.id}
            section={section}
            globalStartIndex={startIndex}
          />
        );
      })}
    </div>
  );
}
