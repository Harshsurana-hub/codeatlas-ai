"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CodeGraphCanvas } from "@/components/CodeGraphCanvas";
import { InspectorPanel } from "@/components/InspectorPanel";
import { RepoGraph, SavedRepoSummary } from "@/types/graph";
import {
  Database,
  GitBranch,
  History,
  Loader2,
  Network,
  Play,
  Search,
} from "lucide-react";

const SUGGESTED_REPOS = [
  "https://github.com/vercel/ai",
  "https://github.com/shadcn-ui/ui",
  "https://github.com/expressjs/express",
];

interface WorkspaceAppProps {
  initialGraph: RepoGraph;
}

export function WorkspaceApp({ initialGraph }: WorkspaceAppProps) {
  const [repoUrl, setRepoUrl] = useState("");
  const [graph, setGraph] = useState<RepoGraph | null>(initialGraph);
  const [repoId, setRepoId] = useState<string | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<string[]>([]);
  const [savedRepos, setSavedRepos] = useState<SavedRepoSummary[]>([]);
  const [showSavedMenu, setShowSavedMenu] = useState(false);

  const selectedNode = useMemo(() => {
    if (!graph || !selectedNodeId) return null;
    return graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [graph, selectedNodeId]);

  async function ingestRepo(options: { demo?: boolean; url?: string }) {
    setLoading(true);
    setError(null);
    setHighlightedNodeIds([]);
    setSelectedNodeId(null);

    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          options.demo ? { demo: true } : { repoUrl: options.url }
        ),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to ingest repository");
      setGraph(data.graph);
      setRepoId(data.repoId || null);
      setPersisted(Boolean(data.persisted));
      refreshSavedRepos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze repository");
    } finally {
      setLoading(false);
    }
  }

  async function refreshSavedRepos() {
    try {
      const res = await fetch("/api/repos");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.repos)) {
        setSavedRepos(data.repos);
      }
    } catch {
      // Ignore silent history fetch errors
    }
  }

  async function loadSavedRepo(id: string) {
    setShowSavedMenu(false);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/repos?id=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok || !data.graph) throw new Error(data.error || "Could not load repo");
      setGraph(data.graph);
      setRepoId(id);
      setPersisted(true);
      setSelectedNodeId(null);
      setHighlightedNodeIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load saved repo");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/repos")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.repos)) {
          setSavedRepos(data.repos);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex h-screen flex-col bg-zinc-950 text-zinc-100">
      {/* Top Navbar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-indigo-500 text-zinc-950 shadow">
            <Network className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-zinc-100">
                CodeAtlas AI
              </h1>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-300">
                Inspired by Graphify (YC S26)
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              Visual Codebase Knowledge Graph &amp; Graph-RAG Impact Analyzer
            </p>
          </div>
        </div>

        {/* URL Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (repoUrl.trim()) ingestRepo({ url: repoUrl.trim() });
          }}
          className="flex flex-1 max-w-xl items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="Paste public GitHub URL (e.g. https://github.com/expressjs/express)"
              aria-label="GitHub Repository URL"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !repoUrl.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-cyan-400 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Build Graph
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => ingestRepo({ demo: true })}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500"
          >
            Demo Repo
          </button>
        </form>

        {/* Right Controls */}
        <div className="relative flex items-center gap-2">
          <div
            className={`hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] sm:flex ${
              persisted
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-zinc-700 bg-zinc-900 text-zinc-400"
            }`}
            title={
              persisted
                ? "Saved in Supabase PostgreSQL"
                : "Running in ephemeral session mode (add Supabase keys to persist)"
            }
          >
            <Database className="h-3 w-3" />
            <span>{persisted ? "Supabase Synced" : "Session Mode"}</span>
          </div>

          {savedRepos.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSavedMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
            >
              <History className="h-3.5 w-3.5" />
              Saved ({savedRepos.length})
            </button>
          )}

          {showSavedMenu && savedRepos.length > 0 && (
            <div className="absolute right-0 top-10 z-50 w-72 rounded-xl border border-zinc-800 bg-zinc-900 p-2 shadow-2xl">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                Recent Supabase Snapshots
              </p>
              <div className="max-h-60 space-y-1 overflow-y-auto">
                {savedRepos.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => loadSavedRepo(r.id)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs text-zinc-200 hover:bg-zinc-800"
                  >
                    <span className="truncate font-mono">
                      {r.owner}/{r.repo_name}
                    </span>
                    <span className="shrink-0 text-[10px] text-zinc-400">
                      {r.node_count}f / {r.edge_count}e
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Secondary Stats / Quick Examples Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-900/40 px-4 py-1.5 text-[11px] text-zinc-400">
        {graph ? (
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={graph.metadata.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 font-mono font-semibold text-zinc-200 hover:text-cyan-300"
            >
              <GitBranch className="h-3.5 w-3.5 text-cyan-400" />
              {graph.metadata.owner}/{graph.metadata.repo}
            </a>
            <span>• {graph.stats.totalFiles} files</span>
            <span>• {graph.stats.totalEdges} dependency edges</span>
            <span>• {graph.stats.totalLines.toLocaleString()} LOC</span>
          </div>
        ) : (
          <span>Loading repository knowledge graph...</span>
        )}

        <div className="hidden items-center gap-2 md:flex">
          <span className="text-zinc-500">Quick try:</span>
          {SUGGESTED_REPOS.map((url) => (
            <button
              key={url}
              type="button"
              onClick={() => {
                setRepoUrl(url);
                ingestRepo({ url });
              }}
              className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-300 hover:border-cyan-500/50 hover:text-cyan-300"
            >
              {url.replace("https://github.com/", "")}
            </button>
          ))}
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="border-b border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Main Split Workspace */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_390px]">
        <section className="relative min-h-[380px]">
          {loading || !graph ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-zinc-400">
              <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
              <p className="text-xs">Parsing AST symbols and building dependency graph...</p>
            </div>
          ) : (
            <CodeGraphCanvas
              graph={graph}
              highlightedNodeIds={highlightedNodeIds}
              selectedNodeId={selectedNodeId}
              onSelectNode={(id) => setSelectedNodeId(id)}
            />
          )}
        </section>

        {graph && (
          <InspectorPanel
            graph={graph}
            repoId={repoId}
            selectedNode={selectedNode}
            onSelectNode={(id) => setSelectedNodeId(id)}
            onHighlightNodes={(ids) => setHighlightedNodeIds(ids)}
          />
        )}
      </main>
    </div>
  );
}
