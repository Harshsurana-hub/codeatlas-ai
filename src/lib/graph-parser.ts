import { FetchedRepoBundle } from "@/lib/github";
import { CodeEdge, CodeNode, ModuleCategory, RepoGraph } from "@/types/graph";

function categorizePath(filePath: string): ModuleCategory {
  const lower = filePath.toLowerCase();
  if (lower.includes("/api/") || lower.includes("route.") || lower.includes("server") || lower.includes("web_app")) return "api";
  if (lower.includes("/components/") || (lower.endsWith(".tsx") && !lower.includes("/app/")) || lower.endsWith(".jsx") || lower === "app.js") return "components";
  if (lower.includes("/lib/") || lower.includes("/utils/") || lower.includes("/helpers/") || lower.includes("common") || lower.includes("ingest") || lower.includes("evaluate")) return "lib";
  if (lower.includes("/models/") || lower.includes("/schema") || lower.includes("/types")) return "models";
  if (lower.includes("/app/") || lower.includes("/pages/") || lower.startsWith("main.") || lower.startsWith("index.")) return "app";
  if (lower.includes("config")) return "config";
  return "other";
}

function extractSymbolsAndExports(content: string): {
  exports: string[];
  symbols: string[];
  importsRaw: string[];
} {
  const exportsList = new Set<string>();
  const symbolsList = new Set<string>();
  const importsList = new Set<string>();

  // JS/TS imports: import ... from '...' | require('...')
  const importRegex = /(?:import\s+(?:[\s\S]*?)\s+from\s+|import\s+|require\s*\()\s*['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(content)) !== null) {
    importsList.add(match[1]);
  }

  // Python imports: from x.y import z | import x, y as z
  const pyFromRegex = /^\s*from\s+([A-Za-z0-9_.]+)\s+import\s+/gm;
  while ((match = pyFromRegex.exec(content)) !== null) {
    importsList.add(match[1]);
  }

  const pyImportRegex = /^\s*import\s+([A-Za-z0-9_.,\s]+?)(?:#.*)?$/gm;
  while ((match = pyImportRegex.exec(content)) !== null) {
    const raw = match[1];
    if (raw.includes("'") || raw.includes('"') || raw.includes("{")) continue;
    for (const part of raw.split(",")) {
      const mod = part.trim().split(/\s+as\s+/)[0]?.trim();
      if (mod) importsList.add(mod);
    }
  }

  // Exports & named functions/classes/const arrows
  const exportDeclRegex = /export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|interface|type)\s+([A-Za-z0-9_]+)/g;
  while ((match = exportDeclRegex.exec(content)) !== null) {
    exportsList.add(match[1]);
    symbolsList.add(match[1]);
  }

  const funcRegex = /(?:^|\n)\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)/g;
  while ((match = funcRegex.exec(content)) !== null) {
    symbolsList.add(match[1]);
  }

  const pyDefRegex = /(?:^|\n)\s*(?:async\s+)?def\s+([A-Za-z0-9_]+)/g;
  while ((match = pyDefRegex.exec(content)) !== null) {
    symbolsList.add(match[1]);
  }

  const classRegex = /(?:^|\n)\s*(?:export\s+)?class\s+([A-Za-z0-9_]+)/g;
  while ((match = classRegex.exec(content)) !== null) {
    symbolsList.add(match[1]);
  }

  return {
    exports: Array.from(exportsList).slice(0, 12),
    symbols: Array.from(symbolsList).slice(0, 16),
    importsRaw: Array.from(importsList),
  };
}

function resolveImportPath(
  sourcePath: string,
  importSpec: string,
  allPaths: Set<string>
): string | null {
  let candidateBase: string | null = null;

  if (importSpec.startsWith("@/")) {
    const sub = importSpec.slice(2);
    candidateBase = allPaths.has(`src/${sub}`) || hasAnyExt(`src/${sub}`, allPaths)
      ? `src/${sub}`
      : sub;
  } else if (importSpec.startsWith("./") || importSpec.startsWith("../")) {
    const sourceParts = sourcePath.split("/").slice(0, -1);
    const relParts = importSpec.split("/");
    for (const part of relParts) {
      if (part === "." || part === "") continue;
      if (part === "..") sourceParts.pop();
      else sourceParts.push(part);
    }
    candidateBase = sourceParts.join("/");
  } else if (importSpec.startsWith(".")) {
    // Python relative import like .auth
    const sourceDir = sourcePath.split("/").slice(0, -1).join("/");
    const clean = importSpec.replace(/^\.+/, "").replace(/\./g, "/");
    candidateBase = sourceDir ? `${sourceDir}/${clean}` : clean;
  } else if (!importSpec.includes("/")) {
    // Bare Python module import like `import common` or `from src.common import x`
    const asPath = importSpec.replace(/\./g, "/");
    const sourceDir = sourcePath.split("/").slice(0, -1).join("/");
    const sameDirCandidate = sourceDir ? `${sourceDir}/${asPath}` : asPath;
    return (
      matchExistingFile(sameDirCandidate, allPaths) ||
      matchExistingFile(asPath, allPaths) ||
      matchExistingFile(`src/${asPath}`, allPaths)
    );
  }

  if (!candidateBase) return null;
  return matchExistingFile(candidateBase, allPaths);
}

const RESOLVE_EXTS = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".py", ".go", "/index.ts", "/index.tsx", "/index.js"];

function hasAnyExt(base: string, allPaths: Set<string>): boolean {
  return RESOLVE_EXTS.some((ext) => allPaths.has(`${base}${ext}`));
}

function matchExistingFile(base: string, allPaths: Set<string>): string | null {
  for (const ext of RESOLVE_EXTS) {
    const candidate = `${base}${ext}`;
    if (allPaths.has(candidate)) return candidate;
  }
  return null;
}

export function buildRepoGraph(bundle: FetchedRepoBundle): RepoGraph {
  const allPaths = new Set(bundle.files.map((f) => f.path));
  const nodesMap = new Map<string, CodeNode>();
  const edges: CodeEdge[] = [];
  const edgeKeys = new Set<string>();

  for (const file of bundle.files) {
    const { exports, symbols, importsRaw } = extractSymbolsAndExports(file.content);
    const label = file.path.split("/").pop() || file.path;
    const extIdx = label.lastIndexOf(".");
    const extension = extIdx === -1 ? "" : label.slice(extIdx);

    nodesMap.set(file.path, {
      id: file.path,
      label,
      path: file.path,
      extension,
      category: categorizePath(file.path),
      linesOfCode: file.content.split("\n").length,
      exports,
      symbols,
      importsRaw,
      inDegree: 0,
      outDegree: 0,
      snippet: file.content.slice(0, 1400),
    });
  }

  for (const node of nodesMap.values()) {
    for (const imp of node.importsRaw) {
      const target = resolveImportPath(node.path, imp, allPaths);
      if (target && target !== node.id) {
        const edgeKey = `${node.id}->${target}`;
        if (!edgeKeys.has(edgeKey)) {
          edgeKeys.add(edgeKey);
          edges.push({
            id: edgeKey,
            source: node.id,
            target,
            type: "imports",
          });
          node.outDegree += 1;
          const targetNode = nodesMap.get(target);
          if (targetNode) targetNode.inDegree += 1;
        }
      }
    }
  }

  const nodes = Array.from(nodesMap.values());
  const categories: Record<string, number> = {};
  let totalLines = 0;

  for (const n of nodes) {
    totalLines += n.linesOfCode;
    categories[n.category] = (categories[n.category] || 0) + 1;
  }

  const topHubs = [...nodes]
    .sort((a, b) => b.inDegree - a.inDegree)
    .slice(0, 5)
    .map((n) => ({ id: n.id, inDegree: n.inDegree }));

  return {
    metadata: bundle.metadata,
    nodes,
    edges,
    stats: {
      totalFiles: nodes.length,
      totalEdges: edges.length,
      totalLines,
      categories,
      topHubs,
    },
  };
}

/**
 * Graph-RAG Neighborhood Traversal:
 * Finds seed nodes matching the user query, then performs a 2-hop undirected BFS
 * to retrieve structurally connected files for LLM context.
 */
export function traverseNeighborhood(
  graph: RepoGraph,
  question: string,
  maxNodes = 12
): CodeNode[] {
  const tokens = question
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);

  const scored = graph.nodes.map((node) => {
    const haystack = `${node.path} ${node.exports.join(" ")} ${node.symbols.join(" ")} ${node.snippet.slice(0, 500)}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (node.path.toLowerCase().includes(tok)) score += 6;
      if (node.symbols.some((s) => s.toLowerCase().includes(tok))) score += 5;
      if (haystack.includes(tok)) score += 2;
    }
    score += Math.min(node.inDegree, 4); // slight boost for architectural hubs
    return { node, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const seeds = scored.slice(0, 3).map((s) => s.node.id);

  // Build undirected adjacency list
  const adj = new Map<string, string[]>();
  for (const edge of graph.edges) {
    adj.set(edge.source, [...(adj.get(edge.source) || []), edge.target]);
    adj.set(edge.target, [...(adj.get(edge.target) || []), edge.source]);
  }

  const visited = new Set<string>();
  const queue: { id: string; depth: number }[] = seeds.map((id) => ({ id, depth: 0 }));

  while (queue.length > 0 && visited.size < maxNodes) {
    const current = queue.shift()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);

    if (current.depth < 2) {
      for (const neighbor of adj.get(current.id) || []) {
        if (!visited.has(neighbor)) {
          queue.push({ id: neighbor, depth: current.depth + 1 });
        }
      }
    }
  }

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  return Array.from(visited)
    .map((id) => nodeMap.get(id))
    .filter((n): n is CodeNode => Boolean(n));
}

/**
 * Deterministic Blast-Radius Traversal:
 * Walks reverse dependency edges (A -> B means A imports B; changing B affects A).
 */
export function computeBlastRadius(graph: RepoGraph, targetNodeId: string): {
  directDependents: string[];
  transitiveDependents: string[];
} {
  const reverseAdj = new Map<string, string[]>();
  for (const edge of graph.edges) {
    reverseAdj.set(edge.target, [...(reverseAdj.get(edge.target) || []), edge.source]);
  }

  const directDependents = reverseAdj.get(targetNodeId) || [];
  const visited = new Set<string>([targetNodeId]);
  const queue = [...directDependents];
  const transitive: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (visited.has(curr)) continue;
    visited.add(curr);
    transitive.push(curr);
    for (const parent of reverseAdj.get(curr) || []) {
      if (!visited.has(parent)) {
        queue.push(parent);
      }
    }
  }

  return {
    directDependents,
    transitiveDependents: transitive,
  };
}
