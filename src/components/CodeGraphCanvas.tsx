"use client";

import React, { useEffect, useMemo } from "react";
import {
  Background,
  Controls,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  Node,
  NodeProps,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "dagre";
import { CodeNode, ModuleCategory, RepoGraph } from "@/types/graph";
import { FileCode2, GitFork, Sparkles } from "lucide-react";

interface CodeNodeData extends Record<string, unknown> {
  codeNode: CodeNode;
  isHighlighted: boolean;
  isSelected: boolean;
}

const CATEGORY_STYLES: Record<
  ModuleCategory,
  { badge: string; border: string; accent: string }
> = {
  app: {
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    border: "border-sky-500/40",
    accent: "#38bdf8",
  },
  api: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    border: "border-emerald-500/40",
    accent: "#34d399",
  },
  components: {
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    border: "border-violet-500/40",
    accent: "#a78bfa",
  },
  lib: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    border: "border-amber-500/40",
    accent: "#fbbf24",
  },
  models: {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    border: "border-rose-500/40",
    accent: "#fb7185",
  },
  config: {
    badge: "bg-slate-500/20 text-slate-300 border-slate-500/30",
    border: "border-slate-500/40",
    accent: "#94a3b8",
  },
  other: {
    badge: "bg-zinc-500/20 text-zinc-300 border-zinc-500/30",
    border: "border-zinc-600/40",
    accent: "#a1a1aa",
  },
};

function CodeGraphNode({ data }: NodeProps<Node<CodeNodeData>>) {
  const { codeNode, isHighlighted, isSelected } = data;
  const style = CATEGORY_STYLES[codeNode.category] || CATEGORY_STYLES.other;

  return (
    <div
      className={`w-[228px] rounded-xl border bg-zinc-950/95 px-3.5 py-2.5 shadow-lg transition-all ${
        isSelected
          ? "border-cyan-400 ring-2 ring-cyan-400/50 shadow-cyan-500/20"
          : isHighlighted
            ? "border-amber-400 ring-2 ring-amber-400/40 shadow-amber-500/20"
            : `${style.border} hover:border-zinc-400`
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-0 !bg-zinc-500"
      />
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <FileCode2 className="h-4 w-4 shrink-0 text-zinc-400" />
          <span className="truncate text-xs font-semibold text-zinc-100">
            {codeNode.label}
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${style.badge}`}
        >
          {codeNode.category}
        </span>
      </div>

      <p className="mt-1 truncate font-mono text-[10px] text-zinc-400">
        {codeNode.path}
      </p>

      <div className="mt-2 flex items-center justify-between border-t border-zinc-800/80 pt-1.5 text-[10px] text-zinc-400">
        <span className="flex items-center gap-1">
          <GitFork className="h-3 w-3" />
          in:{codeNode.inDegree} / out:{codeNode.outDegree}
        </span>
        <span>{codeNode.symbols.length} symbols</span>
      </div>

      {isHighlighted && (
        <div className="mt-1.5 flex items-center gap-1 text-[10px] font-medium text-amber-300">
          <Sparkles className="h-3 w-3" />
          <span>Graph-RAG Match</span>
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-zinc-500"
      />
    </div>
  );
}

const nodeTypes = { codeNode: CodeGraphNode };

function applyDagreLayout(nodes: Node<CodeNodeData>[], edges: Edge[]): Node<CodeNodeData>[] {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "TB", nodesep: 42, ranksep: 68 });

  nodes.forEach((n) => {
    g.setNode(n.id, { width: 228, height: 102 });
  });
  edges.forEach((e) => {
    g.setEdge(e.source, e.target);
  });

  dagre.layout(g);

  return nodes.map((n) => {
    const pos = g.node(n.id);
    return {
      ...n,
      position: {
        x: pos.x - 114,
        y: pos.y - 51,
      },
    };
  });
}

interface CodeGraphCanvasProps {
  graph: RepoGraph;
  highlightedNodeIds: string[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
}

export function CodeGraphCanvas({
  graph,
  highlightedNodeIds,
  selectedNodeId,
  onSelectNode,
}: CodeGraphCanvasProps) {
  const highlightSet = useMemo(() => new Set(highlightedNodeIds), [highlightedNodeIds]);

  const { layoutNodes, layoutEdges } = useMemo(() => {
    const rawNodes: Node<CodeNodeData>[] = graph.nodes.map((n) => ({
      id: n.id,
      type: "codeNode",
      position: { x: 0, y: 0 },
      data: {
        codeNode: n,
        isHighlighted: highlightSet.has(n.id),
        isSelected: selectedNodeId === n.id,
      },
    }));

    const rawEdges: Edge[] = graph.edges.map((e) => {
      const active =
        highlightSet.has(e.source) && highlightSet.has(e.target);
      const selectedEdge =
        selectedNodeId === e.source || selectedNodeId === e.target;

      return {
        id: e.id,
        source: e.source,
        target: e.target,
        animated: active || selectedEdge,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: active ? "#fbbf24" : selectedEdge ? "#22d3ee" : "#52525b",
        },
        style: {
          stroke: active ? "#fbbf24" : selectedEdge ? "#22d3ee" : "#3f3f46",
          strokeWidth: active || selectedEdge ? 2.2 : 1.3,
        },
      };
    });

    return {
      layoutNodes: applyDagreLayout(rawNodes, rawEdges),
      layoutEdges: rawEdges,
    };
  }, [graph, highlightSet, selectedNodeId]);

  const [nodes, setNodes, onNodesChange] = useNodesState(layoutNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(layoutEdges);

  useEffect(() => {
    setNodes(layoutNodes);
    setEdges(layoutEdges);
  }, [layoutNodes, layoutEdges, setNodes, setEdges]);

  return (
    <div className="relative h-full w-full bg-zinc-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={(_, node) => onSelectNode(node.id)}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#27272a" gap={20} size={1} />
        <Controls className="!border-zinc-800 !bg-zinc-900 !text-zinc-200" />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            const d = n.data as CodeNodeData | undefined;
            if (!d) return "#52525b";
            if (d.isSelected) return "#22d3ee";
            if (d.isHighlighted) return "#fbbf24";
            return CATEGORY_STYLES[d.codeNode.category]?.accent || "#71717a";
          }}
          className="!border !border-zinc-800 !bg-zinc-900/90"
        />
      </ReactFlow>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-3 left-14 flex flex-wrap gap-1.5 rounded-lg border border-zinc-800/90 bg-zinc-950/90 px-2.5 py-1.5 text-[10px] text-zinc-300 backdrop-blur">
        {(["app", "api", "components", "lib", "models"] as ModuleCategory[]).map((cat) => (
          <span key={cat} className="flex items-center gap-1">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: CATEGORY_STYLES[cat].accent }}
            />
            {cat}
          </span>
        ))}
      </div>
    </div>
  );
}
