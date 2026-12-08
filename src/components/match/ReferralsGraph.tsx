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
import type { ReferralRow } from "@/hooks/match";

// Visão de grafo das indicações: cada nó é um membro, cada aresta é um
// "referrer → invited". Mostra cascatas (A indicou B, B indicou C, etc.) e
// onde a corrente parou. Convites pendentes (email registrado mas user ainda
// não cadastrou) aparecem como nós tracejados/opacos.

const H_SPACING = 200;
const V_SPACING = 110;
const NODE_WIDTH = 170;

type Status = "root" | "joined" | "pending";

interface ReferralNodeData extends Record<string, unknown> {
  name: string;
  sublabel?: string;
  status: Status;
}

function ReferralNode({ data }: NodeProps<Node<ReferralNodeData>>) {
  const isPending = data.status === "pending";
  return (
    <div
      className={cn(
        "px-3 py-2 rounded-md border bg-card text-card-foreground shadow-sm",
        "transition-colors",
        isPending && "opacity-60 border-dashed bg-muted/40",
        data.status === "joined" && "border-emerald-500/70",
        data.status === "root" && "border-[#93000E]/70 bg-[#93000E]/5",
      )}
      style={{ width: NODE_WIDTH }}
    >
      <Handle type="target" position={Position.Top} className="!bg-muted-foreground/40" />
      <p className="text-xs font-medium truncate" title={data.name}>
        {data.name}
      </p>
      {data.sublabel && (
        <p
          className="text-[10px] text-muted-foreground truncate"
          title={data.sublabel}
        >
          {data.sublabel}
        </p>
      )}
      <Handle type="source" position={Position.Bottom} className="!bg-muted-foreground/40" />
    </div>
  );
}

const nodeTypes: NodeTypes = { referral: ReferralNode };

// Tidy-tree layout simples: largura de uma subárvore = soma das subárvores
// dos filhos (mínimo 1). Posiciona filhos lado a lado e centraliza o pai
// acima deles. Roots empilham horizontalmente.
function buildLayout(referrals: ReferralRow[]): { nodes: Node<ReferralNodeData>[]; edges: Edge[] } {
  if (referrals.length === 0) return { nodes: [], edges: [] };

  type NodeMeta = { name: string; sublabel?: string; status: Status };
  const meta = new Map<string, NodeMeta>();
  const children = new Map<string, string[]>();
  const allInvitedKeys = new Set<string>();
  const referrerIds = new Set<string>();

  const edges: Edge[] = [];

  for (const r of referrals) {
    referrerIds.add(r.referrer_user_id);
    // Referrer: registra com nome (status pode ser sobrescrito depois p/ "joined")
    if (!meta.has(r.referrer_user_id)) {
      meta.set(r.referrer_user_id, {
        name: r.referrer_name ?? "(sem nome)",
        status: "root",
      });
    }

    // Chave do invited: user_id se cadastrou; senão um id sintético pra email
    const invitedKey = r.invited_user_id ?? `email:${r.invited_email ?? "?"}:${r.id}`;
    const invitedName =
      r.invited_name ?? r.invited_email ?? "(convite enviado)";
    const invitedSublabel = r.invited_user_id ? r.invited_email ?? undefined : "Pendente";
    if (!meta.has(invitedKey)) {
      meta.set(invitedKey, {
        name: invitedName,
        sublabel: invitedSublabel,
        status: r.status === "joined" ? "joined" : "pending",
      });
    }

    allInvitedKeys.add(invitedKey);
    const list = children.get(r.referrer_user_id) ?? [];
    list.push(invitedKey);
    children.set(r.referrer_user_id, list);

    edges.push({
      id: r.id,
      source: r.referrer_user_id,
      target: invitedKey,
      type: "smoothstep",
      animated: r.status === "joined",
      style: {
        stroke: r.status === "joined" ? "#10b981" : "#94a3b8",
        strokeDasharray: r.status === "joined" ? undefined : "4 3",
      },
      markerEnd: { type: MarkerType.ArrowClosed, color: r.status === "joined" ? "#10b981" : "#94a3b8" },
    });
  }

  // Roots: referrers que não aparecem como invited de ninguém
  const roots = [...referrerIds].filter((id) => !allInvitedKeys.has(id));
  // Casos órfãos: invited sem entry de referrer? Não acontece (referrer sempre populado), mas defensivo
  for (const k of meta.keys()) {
    if (!referrerIds.has(k) && !allInvitedKeys.has(k)) roots.push(k);
  }

  const positions = new Map<string, { x: number; y: number }>();
  const visiting = new Set<string>();

  function subtreeWidth(id: string): number {
    const c = children.get(id) ?? [];
    if (c.length === 0) return 1;
    return c.reduce((s, child) => s + subtreeWidth(child), 0);
  }

  function place(id: string, depth: number, xStart: number) {
    if (visiting.has(id)) return; // ciclo defensivo
    visiting.add(id);
    const c = children.get(id) ?? [];
    if (c.length === 0) {
      positions.set(id, {
        x: xStart * H_SPACING,
        y: depth * V_SPACING,
      });
      return;
    }
    let cursor = xStart;
    for (const child of c) {
      const w = subtreeWidth(child);
      place(child, depth + 1, cursor);
      cursor += w;
    }
    const firstChild = positions.get(c[0]);
    const lastChild = positions.get(c[c.length - 1]);
    if (firstChild && lastChild) {
      positions.set(id, {
        x: (firstChild.x + lastChild.x) / 2,
        y: depth * V_SPACING,
      });
    } else {
      positions.set(id, { x: xStart * H_SPACING, y: depth * V_SPACING });
    }
  }

  let rootCursor = 0;
  for (const root of roots) {
    const w = subtreeWidth(root);
    place(root, 0, rootCursor);
    rootCursor += w + 1; // gap entre árvores
  }

  // Marca referrers que TAMBÉM são invited (joined) como "joined" (não root)
  for (const id of referrerIds) {
    if (allInvitedKeys.has(id)) {
      const m = meta.get(id);
      if (m && m.status === "root") m.status = "joined";
    }
  }

  const nodes: Node<ReferralNodeData>[] = [...meta.entries()].map(([id, m]) => ({
    id,
    type: "referral",
    position: positions.get(id) ?? { x: 0, y: 0 },
    data: m,
    draggable: true,
    selectable: false,
  }));

  return { nodes, edges };
}

export function ReferralsGraph({ referrals }: { referrals: ReferralRow[] }) {
  const { nodes, edges } = useMemo(() => buildLayout(referrals), [referrals]);

  if (referrals.length === 0) {
    return (
      <p className="p-6 text-sm text-muted-foreground text-center">
        Nenhuma indicação registrada ainda.
      </p>
    );
  }

  return (
    <div className="w-full" style={{ height: 560 }}>
      <ReactFlowProvider>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          connectionLineType={ConnectionLineType.SmoothStep}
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
          <span className="inline-block w-3 h-3 rounded border border-[#93000E]/70 bg-[#93000E]/5" />
          Membro inicial (sem referrer no grafo)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded border border-emerald-500/70 bg-card" />
          Convertido
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded border border-dashed bg-muted/40" />
          Convite pendente
        </span>
      </div>
    </div>
  );
}
