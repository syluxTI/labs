export type NodeStatus = "completed" | "current" | "locked";

export interface PathNode {
  id: string;
  title: string;
  description: string;
  icon: string; // lucide icon name
  status: NodeStatus;
  xp?: number;
  durationMinutes?: number;
}

export interface PathSection {
  id: string;
  title: string;
  pilar: string; // CSS var key: "estrategia", "pessoas", etc.
  nodes: PathNode[];
}
