export type ModuleCategory =
  | "app"
  | "components"
  | "lib"
  | "api"
  | "models"
  | "config"
  | "other";

export interface CodeNode {
  id: string; // normalized file path, e.g. "src/lib/auth.ts"
  label: string; // file basename, e.g. "auth.ts"
  path: string;
  extension: string;
  category: ModuleCategory;
  linesOfCode: number;
  exports: string[];
  symbols: string[]; // functions, classes, components
  importsRaw: string[];
  inDegree: number; // how many files import this file
  outDegree: number; // how many files this file imports
  snippet: string; // truncated source code for Graph-RAG context
}

export interface CodeEdge {
  id: string;
  source: string;
  target: string;
  type: "imports" | "calls";
}

export interface RepoMetadata {
  owner: string;
  repo: string;
  branch: string;
  url: string;
  description: string;
  stars?: number;
  language?: string;
}

export interface RepoGraph {
  metadata: RepoMetadata;
  nodes: CodeNode[];
  edges: CodeEdge[];
  stats: {
    totalFiles: number;
    totalEdges: number;
    totalLines: number;
    categories: Record<string, number>;
    topHubs: { id: string; inDegree: number }[];
  };
}

export interface GraphQueryResponse {
  answer: string;
  highlightedNodeIds: string[];
  reasoningSteps: string[];
  subgraphNodeCount: number;
  mode: "gemini" | "deterministic-fallback";
  fallbackReason?: string;
}

export interface ImpactAnalysisResponse {
  targetNodeId: string;
  directDependents: string[];
  transitiveDependents: string[];
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  summary: string;
  breakingRisks: string[];
  refactorChecklist: string[];
  highlightedNodeIds: string[];
  mode: "gemini" | "deterministic-fallback";
}

export interface SavedRepoSummary {
  id: string;
  repo_url: string;
  owner: string;
  repo_name: string;
  node_count: number;
  edge_count: number;
  created_at: string;
}
