import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Background,
  ConnectionLineType,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Building2, CheckCircle2, ChevronDown, Circle, Package, User2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MaestroOwnership } from '@/hooks/maestro/useMaestroOwnership';
import { type ActivityScope } from '@/hooks/maestro/useActivityDefinitions';
import { useCompletedActivities } from '@/hooks/maestro/useCompletedActivities';
import { ACTIVITY_SCOPES } from '@/lib/maestro/activity-scopes';
import { activityLabel } from './editorial/BlocoSideNav';
import { activityHref, locateActivity } from '@/lib/maestro/activity-catalog';

interface BusinessMindMapProps {
  data: MaestroOwnership;
  className?: string;
}

interface ActivityItem {
  activity_key: string;
  label: string;
  href: string;
  day: number;
  blocoId: number;
  blocoTitle: string;
}
type ScopedActivity = ActivityItem & { isDone: boolean };

// Layout geometry (px). Distances chosen so a Pro tier (1 business / 2
// products) fits the default fitView, and so an expanded Business tier with
// activity branches still pans/zooms cleanly. Activities radiate around
// their parent — single-expansion mode means only one parent's leaves are
// on screen at a time, so collisions with sibling branches don't happen.
const RING = {
  business: 360,
  product: 280,
};
const ARC = {
  ownerSpan: Math.PI * 0.6, // ~108° fan-out for businesses below the owner
  productSpan: Math.PI * 0.55,
};
const ACTIVITY = {
  baseRadius: 360,
  itemArc: 130, // arc length per leaf — drives radius growth as count grows
  ownerSpan: Math.PI, // 180° upward arc; businesses sit below
  branchSpan: Math.PI * 1.5, // 270° around any non-owner parent
};

interface XY {
  x: number;
  y: number;
}

// Spread `count` items along an arc centered on `radialAngle`, looking out
// from `parent` at `radius`. Used for products around a business.
function fanFromParent(
  parent: XY,
  radialAngle: number,
  count: number,
  radius: number,
  span: number,
): XY[] {
  if (count === 0) return [];
  if (count === 1) {
    return [
      {
        x: parent.x + Math.cos(radialAngle) * radius,
        y: parent.y + Math.sin(radialAngle) * radius,
      },
    ];
  }
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1) - 0.5; // -0.5 → 0.5
    const angle = radialAngle + t * span;
    return {
      x: parent.x + Math.cos(angle) * radius,
      y: parent.y + Math.sin(angle) * radius,
    };
  });
}

// Activity leaves radiate around their parent. Owner gets a 180° arc
// upward (since businesses radiate downward); every other parent gets
// a 270° arc centered along its outward radial vector from the owner.
// Radius scales with leaf count so 25 product-scoped leaves don't end
// up stacked on top of each other.
function activityAroundPositions(
  parent: XY,
  isOwner: boolean,
  count: number,
): XY[] {
  if (count === 0) return [];
  const { baseRadius, itemArc, ownerSpan, branchSpan } = ACTIVITY;
  const span = isOwner ? ownerSpan : branchSpan;
  const centerAngle = isOwner
    ? -Math.PI / 2 // straight up
    : Math.atan2(parent.y, parent.x); // outward from owner

  const radius = Math.max(baseRadius, (count * itemArc) / span);

  if (count === 1) {
    return [
      {
        x: parent.x + Math.cos(centerAngle) * radius,
        y: parent.y + Math.sin(centerAngle) * radius,
      },
    ];
  }

  const startAngle = centerAngle - span / 2;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const angle = startAngle + t * span;
    return {
      x: parent.x + Math.cos(angle) * radius,
      y: parent.y + Math.sin(angle) * radius,
    };
  });
}

// Owner sits at (0, 0). Businesses fan out below in a downward arc. The
// returned angle for each business is the radial direction from the owner
// — children (products, activities) reuse it to fan further outward.
function ownerChildPositions(count: number, radius: number, span: number) {
  if (count === 0) return [] as Array<{ pos: XY; radialAngle: number }>;
  const center = Math.PI / 2; // straight down
  if (count === 1) return [{ pos: { x: 0, y: radius }, radialAngle: center }];
  const start = center - span / 2;
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const angle = start + t * span;
    return {
      pos: { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius },
      radialAngle: angle,
    };
  });
}

// ────────────────────────── Public component ──────────────────────────

export function BusinessMindMap({ data, className }: BusinessMindMapProps) {
  return (
    <ReactFlowProvider>
      <BusinessMindMapInner data={data} className={className} />
    </ReactFlowProvider>
  );
}

function BusinessMindMapInner({ data, className }: BusinessMindMapProps) {
  const { owner, businesses } = data;
  const navigate = useNavigate();
  const completion = useCompletedActivities();
  // Single-expansion: opening one node collapses any other open one so
  // their activity columns can't overlap each other.
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggle = useCallback((key: string) => {
    setExpanded((prev) => (prev.has(key) ? new Set() : new Set([key])));
  }, []);

  // Static activity catalog → labeled entries for each scope, sorted in
  // chronological program order so the fan-out reads left-to-right by Manual.
  const byScope = useMemo(() => {
    const buckets: Record<ActivityScope, ActivityItem[]> = {
      user: [],
      business: [],
      product: [],
    };
    for (const def of ACTIVITY_SCOPES) {
      const loc = locateActivity(def.activity_key);
      if (!loc) continue;
      const href = activityHref(def.activity_key);
      if (!href) continue;
      buckets[def.scope].push({
        activity_key: def.activity_key,
        label: activityLabel(def.activity_key),
        href,
        day: loc.day,
        blocoId: loc.blocoId,
        blocoTitle: loc.blocoTitle,
      });
    }
    for (const arr of Object.values(buckets)) {
      arr.sort((a, b) => (a.day === b.day ? a.blocoId - b.blocoId : a.day - b.day));
    }
    return buckets;
  }, []);

  const stamp = useCallback(
    (activity: ActivityItem, targetIdForScope: string | null, scope: ActivityScope): ScopedActivity => {
      const entry = completion.getCompletion(activity.activity_key);
      const isDone =
        scope === 'user'
          ? entry.isComplete
          : targetIdForScope
            ? entry.doneTargetIds.has(targetIdForScope)
            : false;
      return { ...activity, isDone };
    },
    [completion],
  );

  // Build the graph from current state. Owner anchors the layout at (0, 0);
  // every other node is positioned relative to it.
  const { nodes, edges } = useMemo(() => {
    const ns: Node[] = [];
    const es: Edge[] = [];

    ns.push({
      id: 'owner',
      type: 'owner',
      position: { x: 0, y: 0 },
      data: {
        label: owner.full_name,
        sublabel: owner.email || 'Proprietário',
        isExpanded: expanded.has('owner'),
        onClick: () => toggle('owner'),
      },
    });

    // Owner's activities (when expanded) stack upward from the owner so
    // they don't collide with the businesses radiating downward.
    if (expanded.has('owner')) {
      const acts = byScope.user.map((a) => stamp(a, null, 'user'));
      const positions = activityAroundPositions({ x: 0, y: 0 }, true, acts.length);
      acts.forEach((a, i) => {
        const id = `act:owner:${a.activity_key}`;
        ns.push({
          id,
          type: 'activity',
          position: positions[i],
          data: {
            label: a.label,
            blocoTitle: a.blocoTitle,
            day: a.day,
            isDone: a.isDone,
            onClick: () => navigate(a.href),
          },
        });
        es.push({ id: `e:owner:${id}`, source: 'owner', target: id, type: 'default' });
      });
    }

    // Businesses fan out below the owner.
    const bizSlots = ownerChildPositions(businesses.length, RING.business, ARC.ownerSpan);
    businesses.forEach((biz, bi) => {
      const slot = bizSlots[bi];
      const bizNodeId = `biz:${biz.id}`;
      const bizExpanded = expanded.has(`business:${biz.id}`);
      ns.push({
        id: bizNodeId,
        type: 'business',
        position: slot.pos,
        data: {
          label: biz.name,
          sublabel: biz.is_primary ? 'Negócio principal' : 'Negócio',
          isExpanded: bizExpanded,
          onClick: () => toggle(`business:${biz.id}`),
        },
      });
      es.push({ id: `e:owner:${bizNodeId}`, source: 'owner', target: bizNodeId, type: 'default' });

      // This business's products fan further outward along the same radial.
      const productSlots = fanFromParent(
        slot.pos,
        slot.radialAngle,
        biz.products.length,
        RING.product,
        ARC.productSpan,
      );
      biz.products.forEach((p, pi) => {
        const prodNodeId = `prod:${p.id}`;
        const prodExpanded = expanded.has(`product:${p.id}`);
        const prodPos = productSlots[pi];
        ns.push({
          id: prodNodeId,
          type: 'product',
          position: prodPos,
          data: {
            label: p.name,
            sublabel: p.is_primary ? 'Produto principal' : 'Produto',
            isExpanded: prodExpanded,
            onClick: () => toggle(`product:${p.id}`),
          },
        });
        es.push({ id: `e:${bizNodeId}:${prodNodeId}`, source: bizNodeId, target: prodNodeId, type: 'default' });

        // Product-scoped activity branch — vertical column to whichever
        // side of the product is farther from the central axis.
        if (prodExpanded) {
          const acts = byScope.product.map((a) => stamp(a, p.id, 'product'));
          const positions = activityAroundPositions(prodPos, false, acts.length);
          acts.forEach((a, ai) => {
            const id = `act:prod:${p.id}:${a.activity_key}`;
            ns.push({
              id,
              type: 'activity',
              position: positions[ai],
              data: {
                label: a.label,
                blocoTitle: a.blocoTitle,
                day: a.day,
                isDone: a.isDone,
                onClick: () => navigate(a.href),
              },
            });
            es.push({ id: `e:${prodNodeId}:${id}`, source: prodNodeId, target: id, type: 'default' });
          });
        }
      });

      // Business-scoped activity branch — vertical column to the side of
      // the business node, opposite the central tree axis.
      if (bizExpanded) {
        const acts = byScope.business.map((a) => stamp(a, biz.id, 'business'));
        const positions = activityAroundPositions(slot.pos, false, acts.length);
        acts.forEach((a, ai) => {
          const id = `act:biz:${biz.id}:${a.activity_key}`;
          ns.push({
            id,
            type: 'activity',
            position: positions[ai],
            data: {
              label: a.label,
              blocoTitle: a.blocoTitle,
              day: a.day,
              isDone: a.isDone,
              onClick: () => navigate(a.href),
            },
          });
          es.push({ id: `e:${bizNodeId}:${id}`, source: bizNodeId, target: id, type: 'default' });
        });
      }
    });

    return { nodes: ns, edges: es };
  }, [owner, businesses, expanded, byScope, stamp, navigate, toggle]);

  return (
    <div
      className={cn(
        'maestro-mindmap relative h-[560px] w-full overflow-hidden rounded-xl border border-border bg-card/40',
        className,
      )}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        defaultEdgeOptions={{
          type: 'default',
          style: { stroke: 'hsl(var(--border))', strokeWidth: 1.5 },
          animated: false,
        }}
        connectionLineType={ConnectionLineType.Bezier}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        proOptions={{ hideAttribution: true }}
        minZoom={0.3}
        maxZoom={1.5}
      >
        <Background gap={24} size={1} color="hsl(var(--border))" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

// ────────────────────────── Custom node types ──────────────────────────

interface ScopeNodeData extends Record<string, unknown> {
  label: string;
  sublabel?: string;
  isExpanded: boolean;
  onClick: () => void;
}

function OwnerNode({ data }: NodeProps) {
  const d = data as ScopeNodeData;
  return (
    <ScopeNode
      icon={<User2 className="h-5 w-5" />}
      label={d.label}
      sublabel={d.sublabel}
      isExpanded={d.isExpanded}
      onClick={d.onClick}
      tone="owner"
    />
  );
}
function BusinessNode({ data }: NodeProps) {
  const d = data as ScopeNodeData;
  return (
    <ScopeNode
      icon={<Building2 className="h-5 w-5" />}
      label={d.label}
      sublabel={d.sublabel}
      isExpanded={d.isExpanded}
      onClick={d.onClick}
      tone="business"
    />
  );
}
function ProductNode({ data }: NodeProps) {
  const d = data as ScopeNodeData;
  return (
    <ScopeNode
      icon={<Package className="h-4 w-4" />}
      label={d.label}
      sublabel={d.sublabel}
      isExpanded={d.isExpanded}
      onClick={d.onClick}
      tone="product"
    />
  );
}

function ScopeNode({
  icon,
  label,
  sublabel,
  isExpanded,
  onClick,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  sublabel?: string;
  isExpanded: boolean;
  onClick: () => void;
  tone: 'owner' | 'business' | 'product';
}) {
  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick();
        }
      }}
      className={cn(
        'group flex cursor-pointer items-center gap-3 rounded-xl border shadow-sm transition-all duration-200',
        'hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
        // Brand red across every tone, intensity tapering from owner → product
        // so hierarchy still reads at a glance.
        tone === 'owner' && 'border-primary/60 bg-primary/10 px-5 py-3 shadow-primary/20 hover:border-primary',
        tone === 'business' && 'border-primary/45 bg-primary/[0.04] px-4 py-3 hover:border-primary/70',
        tone === 'product' && 'border-primary/30 bg-primary/[0.03] px-3 py-2 hover:border-primary/55',
        isExpanded && 'border-primary ring-2 ring-primary/40',
      )}
    >
      <Handle type="target" position={Position.Top} className="!h-0 !w-0 !border-0 !bg-transparent" />
      <Handle type="source" position={Position.Bottom} className="!h-0 !w-0 !border-0 !bg-transparent" />
      <span
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg',
          tone === 'owner' && 'h-9 w-9 bg-primary text-primary-foreground',
          tone === 'business' && 'h-9 w-9 bg-primary/85 text-primary-foreground',
          tone === 'product' && 'h-7 w-7 bg-primary/20 text-primary',
        )}
      >
        {icon}
      </span>
      <div className="min-w-0 max-w-[12rem] text-left">
        <div className={cn('truncate font-semibold leading-tight', tone === 'product' && 'text-sm')}>
          {label}
        </div>
        {sublabel && <div className="truncate text-xs text-muted-foreground">{sublabel}</div>}
      </div>
      <ChevronDown
        className={cn(
          'ml-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
          isExpanded && 'rotate-180 text-primary',
          tone === 'product' && 'h-3.5 w-3.5',
        )}
      />
    </div>
  );
}

interface ActivityNodeData extends Record<string, unknown> {
  label: string;
  blocoTitle: string;
  day: number;
  isDone: boolean;
  onClick: () => void;
}

function ActivityNode({ data }: NodeProps) {
  const d = data as ActivityNodeData;
  return (
    <div
      onClick={d.onClick}
      role="button"
      tabIndex={0}
      title={`Manual ${d.day} · ${d.blocoTitle}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          d.onClick();
        }
      }}
      className={cn(
        'group/leaf flex max-w-[12rem] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-left transition-all',
        'hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
        d.isDone
          ? 'border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-500/60'
          : 'border-primary/25 bg-primary/[0.03] hover:border-primary/50 hover:bg-primary/10',
      )}
    >
      <Handle type="target" position={Position.Top} className="!h-0 !w-0 !border-0 !bg-transparent" />
      {d.isDone ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
      ) : (
        <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
      )}
      <span className="truncate text-xs font-medium leading-tight">{d.label}</span>
    </div>
  );
}

const NODE_TYPES: NodeTypes = {
  owner: OwnerNode,
  business: BusinessNode,
  product: ProductNode,
  activity: ActivityNode,
};
