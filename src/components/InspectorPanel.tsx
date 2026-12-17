"use client";

import React, { useState } from "react";
import {
  CodeNode,
  GraphQueryResponse,
  ImpactAnalysisResponse,
  RepoGraph,
} from "@/types/graph";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Code2,
  Loader2,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

interface InspectorPanelProps {
  graph: RepoGraph;
  repoId: string | null;
  selectedNode: CodeNode | null;
  onSelectNode: (nodeId: string) => void;
  onHighlightNodes: (nodeIds: string[]) => void;
}

type TabKey = "architect" | "impact" | "node";

const STARTER_QUESTIONS = [
  "How does authentication and session verification flow?",
  "Which files are the core architectural hubs?",
  "How do API routes interact with database models?",
];

export function InspectorPanel({
  graph,
  repoId,
  selectedNode,
  onSelectNode,
  onHighlightNodes,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("architect");
  const [question, setQuestion] = useState("");
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryResult, setQueryResult] = useState<GraphQueryResponse | null>(null);
  const [queryError, setQueryError] = useState<string | null>(null);

  const [impactLoading, setImpactLoading] = useState(false);
  const [impactResult, setImpactResult] = useState<ImpactAnalysisResponse | null>(null);
  const [impactError, setImpactError] = useState<string | null>(null);

  async function handleAsk(customQ?: string) {
    const q = (customQ ?? question).trim();
    if (!q) return;
    if (customQ) setQuestion(customQ);

    setQueryLoading(true);
    setQueryError(null);
    try {
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph, question: q, repoId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed");
      setQueryResult(data);
      onHighlightNodes(data.highlightedNodeIds || []);
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : "Query failed");
    } finally {
      setQueryLoading(false);
    }
  }

  async function handleRunImpact(nodeId: string) {
    setActiveTab("impact");
    setImpactLoading(true);
    setImpactError(null);
    try {
      const res = await fetch("/api/impact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph, nodeId, repoId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Impact analysis failed");
      setImpactResult(data);
      onHighlightNodes(data.highlightedNodeIds || []);
    } catch (err) {
      setImpactError(err instanceof Error ? err.message : "Impact analysis failed");
    } finally {
      setImpactLoading(false);
    }
  }

  return (
    <aside className="flex h-full flex-col border-l border-zinc-800 bg-zinc-950 text-zinc-100">
      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-zinc-800 bg-zinc-900/60 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("architect")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition ${
            activeTab === "architect"
              ? "bg-zinc-800 text-cyan-300 shadow"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Bot className="h-3.5 w-3.5" />
          Graph-RAG
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("impact")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition ${
            activeTab === "impact"
              ? "bg-zinc-800 text-amber-300 shadow"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          Blast Radius
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("node")}
          className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition ${
            activeTab === "node"
              ? "bg-zinc-800 text-emerald-300 shadow"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <Code2 className="h-3.5 w-3.5" />
          Node Code
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "architect" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Graph-RAG Architecture Assistant
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Traverses a 2-hop structural subgraph (instead of flat vector chunks) and highlights cited modules on the canvas.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about architecture, auth, data flow..."
                aria-label="Ask Graph-RAG question"
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={queryLoading || !question.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-50"
              >
                {queryLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Ask
              </button>
            </form>

            {/* Starter Prompts */}
            <div className="flex flex-wrap gap-1.5">
              {STARTER_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleAsk(q)}
                  className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-left text-[11px] text-zinc-300 transition hover:border-cyan-500/50 hover:text-cyan-200"
                >
                  {q}
                </button>
              ))}
            </div>

            {queryError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {queryError}
              </div>
            )}

            {queryResult && (
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1 font-medium text-cyan-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Subgraph: {queryResult.subgraphNodeCount} nodes traversed
                  </span>
                  <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase">
                    {queryResult.mode === "gemini" ? "Gemini AI" : "Graph Mode"}
                  </span>
                </div>

                <p className="whitespace-pre-wrap text-xs leading-relaxed text-zinc-200">
                  {queryResult.answer}
                </p>

                {queryResult.reasoningSteps.length > 0 && (
                  <div className="border-t border-zinc-800 pt-2.5">
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                      Execution & Dependency Path
                    </p>
                    <ul className="space-y-1 text-xs text-zinc-300">
                      {queryResult.reasoningSteps.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="border-t border-zinc-800 pt-2.5">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    Cited Nodes (click to inspect)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {queryResult.highlightedNodeIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onSelectNode(id);
                          setActiveTab("node");
                        }}
                        className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono text-[11px] text-amber-200 hover:bg-amber-500/20"
                      >
                        {id}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "impact" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Blast-Radius Impact Analyzer
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Select any node on the graph to trace reverse dependencies and predict breaking changes.
              </p>
            </div>

            {selectedNode ? (
              <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-400">Target File</p>
                  <p className="truncate font-mono text-xs font-semibold text-cyan-300">
                    {selectedNode.id}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={impactLoading}
                  onClick={() => handleRunImpact(selectedNode.id)}
                  className="shrink-0 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {impactLoading ? "Analyzing..." : "Analyze Impact"}
                </button>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-400">
                Click any file node on the graph canvas first, or pick a hub below:
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {graph.stats.topHubs.slice(0, 3).map((hub) => (
                    <button
                      key={hub.id}
                      type="button"
                      onClick={() => {
                        onSelectNode(hub.id);
                        handleRunImpact(hub.id);
                      }}
                      className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-200 hover:border-amber-400"
                    >
                      {hub.id} ({hub.inDegree} callers)
                    </button>
                  ))}
                </div>
              </div>
            )}

            {impactError && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                {impactError}
              </div>
            )}

            {impactResult && (
              <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">
                    Risk Assessment
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      impactResult.riskLevel === "CRITICAL" ||
                      impactResult.riskLevel === "HIGH"
                        ? "bg-red-500/20 text-red-300"
                        : impactResult.riskLevel === "MEDIUM"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-emerald-500/20 text-emerald-300"
                    }`}
                  >
                    {impactResult.riskLevel} RISK
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-center">
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                    <div className="text-lg font-bold text-amber-300">
                      {impactResult.directDependents.length}
                    </div>
                    <div className="text-[10px] text-zinc-400">Direct Dependents</div>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2">
                    <div className="text-lg font-bold text-rose-300">
                      {impactResult.transitiveDependents.length}
                    </div>
                    <div className="text-[10px] text-zinc-400">Total Blast Radius</div>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-zinc-200">
                  {impactResult.summary}
                </p>

                {impactResult.breakingRisks.length > 0 && (
                  <div>
                    <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Potential Breaking Risks
                    </p>
                    <ul className="space-y-1 text-xs text-zinc-300">
                      {impactResult.breakingRisks.map((risk, i) => (
                        <li key={i}>• {risk}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {impactResult.refactorChecklist.length > 0 && (
                  <div>
                    <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Refactor Checklist
                    </p>
                    <ul className="space-y-1 text-xs text-zinc-300">
                      {impactResult.refactorChecklist.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === "node" && (
          <div className="space-y-3">
            {!selectedNode ? (
              <p className="text-xs text-zinc-400">
                Click any node in the knowledge graph to inspect its extracted symbols, exports, and source code.
              </p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-zinc-100">
                      {selectedNode.label}
                    </h3>
                    <p className="truncate font-mono text-[11px] text-zinc-400">
                      {selectedNode.path}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRunImpact(selectedNode.id)}
                    className="shrink-0 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                  >
                    Run Blast Radius
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="font-bold text-zinc-100">{selectedNode.linesOfCode}</div>
                    <div className="text-zinc-400">Lines</div>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="font-bold text-cyan-300">{selectedNode.inDegree}</div>
                    <div className="text-zinc-400">Imported By</div>
                  </div>
                  <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-2">
                    <div className="font-bold text-violet-300">{selectedNode.outDegree}</div>
                    <div className="text-zinc-400">Imports</div>
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    Extracted Symbols
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {selectedNode.symbols.length > 0 ? (
                      selectedNode.symbols.map((sym) => (
                        <span
                          key={sym}
                          className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300"
                        >
                          {sym}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-zinc-500">No named symbols extracted</span>
                    )}
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                    Source Preview
                  </p>
                  <pre className="max-h-72 overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/90 p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
                    {selectedNode.snippet}
                  </pre>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
