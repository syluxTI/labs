import { useMemo } from "react";
import {
  Background,
  ConnectionLineType,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { cn } from "@/lib/utils";
import type { MatchRow } from "@/hooks/match";
import type { MatchInterestStatus } from "@/components/match/types";

// Visão de grafo dos matches: cada nó é uma empresa, cada aresta é um pedido
// de match (from → to). Pares mútuos colapsam em uma única aresta verde
// bidirecional. Layout circular: bom até ~40 empresas; acima disso vira
// emaranhado mas continua legível com zoom.

const NODE_WIDTH = 180;
const MIN_RADIUS = 220;
const NODE_RADIUS = 80; // espaço por nó na circunferência

interface MatchNodeData extends Record<string, unknown> {
  name: string;
  degree: number;
  hasMutual: boolean;
}

function CompanyNode({ data }: NodeProps<Node<MatchNodeData>>) {
  return (
    <div
      className={cn(
        "px-3 py-2 rounded-md border bg-card text-card-foreground shadow-sm",
        data.hasMutual && "border-emerald-500/70",
      )}
      style={{ width: NODE_WIDTH }}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!bg-muted-foreground/40"
      />
      <p className="text-xs font-medium truncate" title={data.name}>
        {data.name}
      </p>
      <p className="text-[10px] text-muted-foreground">
        {data.degree} {data.degree === 1 ? "conexão" : "conexões"}
      </p>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!bg-muted-foreground/40"
      />
    </div>
  );
}

const nodeTypes: NodeTypes = { company: CompanyNode };

const STATUS_STROKE: Record<MatchInterestStatus, string> = {
  pending: "#94a3b8",
  contacted: "#3b82f6",
  mutual: "#10b981",
  dismissed: "#cbd5e1",
};

const STATUS_DASH: Record<MatchInterestStatus, string | undefined> = {
  pending: "4 3",
  contacted: undefined,
  mutual: undefined,
  dismissed: "2 4",
};

function buildLayout(matches: MatchRow[]): { nodes: Node<MatchNodeData>[]; edges: Edge[] } {
  if (matches.length === 0) return { nodes: [], edges: [] };

  const companyName = new Map<string, string>();
  const degree = new Map<string, number>();
  const mutualCompanies = new Set<string>();

  for (const m of matches) {
    companyName.set(m.from_company_id, m.from_company_name ?? "(empresa)");
    companyName.set(m.to_company_id, m.to_company_name ?? "(empresa)");
    degree.set(m.from_company_id, (degree.get(m.from_company_id) ?? 0) + 1);
    degree.set(m.to_company_id, (degree.get(m.to_company_id) ?? 0) + 1);
    if (m.status === "mutual") {
      mutualCompanies.add(m.from_company_id);
      mutualCompanies.add(m.to_company_id);
    }
  }

  const companies = [...companyName.keys()].sort((a, b) => {
    // Mutuals primeiro pra ficarem mais próximos visualmente no anel
    const am = mutualCompanies.has(a) ? 0 : 1;
    const bm = mutualCompanies.has(b) ? 0 : 1;
    if (am !== bm) return am - bm;
    return (degree.get(b) ?? 0) - (degree.get(a) ?? 0);
  });

  // Layout circular: raio cresce com nº de nós pra não sobrepor
  const count = companies.length;
  const circumference = count * NODE_RADIUS * 2;
  const radius = Math.max(MIN_RADIUS, circumference / (2 * Math.PI));
  const positions = new Map<string, { x: number; y: number }>();
  companies.forEach((id, i) => {
    const angle = (i / count) * 2 * Math.PI - Math.PI / 2; // começa no topo
    positions.set(id, {
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
    });
  });

  // Edges: dedupe mútuos (par A↔B aparece 2x no DB, vira 1 aresta)
  const edges: Edge[] = [];
  const mutualHandled = new Set<string>();
  for (const m of matches) {
    if (m.status === "mutual") {
      const a =
        m.from_company_id < m.to_company_id ? m.from_company_id : m.to_company_id;
      const b =
        m.from_company_id < m.to_company_id ? m.to_company_id : m.from_company_id;
      const key = `${a}|${b}`;
      if (mutualHandled.has(key)) continue;
      mutualHandled.add(key);
      edges.push({
        id: m.id,
        source: m.from_company_id,
        target: m.to_company_id,
        type: "straight",
        animated: true,
        style: { stroke: STATUS_STROKE.mutual, strokeWidth: 2 },
        markerStart: { type: MarkerType.ArrowClosed, color: STATUS_STROKE.mutual },
        markerEnd: { type: MarkerType.ArrowClosed, color: STATUS_STROKE.mutual },
        label: m.listing_name ?? undefined,
        labelStyle: { fontSize: 10, fill: "#475569" },
        labelBgStyle: { fill: "rgba(255,255,255,0.85)" },
        labelBgPadding: [2, 4],
      });
    } else {
      edges.push({
        id: m.id,
        source: m.from_company_id,
        target: m.to_company_id,
        type: "straight",
        style: {
          stroke: STATUS_STROKE[m.status],
          strokeDasharray: STATUS_DASH[m.status],
          strokeWidth: m.status === "contacted" ? 1.5 : 1,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: STATUS_STROKE[m.status],
        },
        label: m.listing_name ?? undefined,
        labelStyle: { fontSize: 10, fill: "#64748b" },
        labelBgStyle: { fill: "rgba(255,255,255,0.85)" },
        labelBgPadding: [2, 4],
      });
    }
  }

  const nodes: Node<MatchNodeData>[] = companies.map((id) => ({
    id,
    type: "company",
    position: positions.get(id) ?? { x: 0, y: 0 },
    data: {
      name: companyName.get(id) ?? "(empresa)",
      degree: degree.get(id) ?? 0,
      hasMutual: mutualCompanies.has(id),
    },
    draggable: true,
    selectable: false,
  }));

  return { nodes, edges };
}

export function MatchesGraph({ matches }: { matches: MatchRow[] }) {
  const { nodes, edges } = useMemo(() => buildLayout(matches), [matches]);

  if (matches.length === 0) {
    return (
      <p className="p-6 text-sm text-muted-foreground text-center">
        Nenhum match registrado ainda.
      </p>
    );
  }

  return (
    <div className="w-full" style={{ height: 600 }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          connectionLineType={ConnectionLineType.Straight}
          proOptions={{ hideAttribution: true }}
          nodesConnectable={false}
          edgesFocusable={false}
        >
          <Background gap={20} size={1} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </ReactFlowProvider>
      <div className="flex items-center gap-4 mt-3 text-[11px] text-muted-foreground flex-wrap">
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 bg-emerald-500" />
          Mútuo (conectado)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-6 h-0.5 bg-blue-500" />
          Em conversa
        </span>
        <span
          className="flex items-center gap-1.5"
          title="Aresta tracejada"
        >
          <span className="inline-block w-6 border-t border-dashed border-slate-400" />
          Solicitado (pendente)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-6 border-t border-dashed border-slate-300" />
          Fechado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded border border-emerald-500/70" />
          Empresa com pelo menos 1 mútuo
        </span>
      </div>
    </div>
  );
}
