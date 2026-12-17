import { computeBlastRadius, traverseNeighborhood } from "@/lib/graph-parser";
import {
  CodeNode,
  GraphQueryResponse,
  ImpactAnalysisResponse,
  RepoGraph,
} from "@/types/graph";

const GEMINI_MODELS = ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-2.5-flash-latest"];

interface GeminiCallResult<T> {
  data: T | null;
  errorReason?: string;
}

async function callGeminiJson<T>(prompt: string): Promise<GeminiCallResult<T>> {
  const rawKey = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!rawKey) {
    return { data: null, errorReason: "GEMINI_API_KEY is missing in .env.local (restart dev server after saving)." };
  }

  let lastError = "Unknown Gemini error";

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    let res: Response;
    try {
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": rawKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      });
    } catch (err) {
      lastError = `Network error: ${err instanceof Error ? err.message : String(err)}`;
      continue;
    }

    if (!res.ok) {
      const errText = await res.text();
      lastError = `Gemini (${model}) HTTP ${res.status}: ${errText.slice(0, 180)}`;
      console.error("Gemini API error:", res.status, errText);
      continue;
    }

    const payload = await res.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      lastError = `Gemini (${model}) returned an empty response.`;
      continue;
    }

    try {
      return { data: JSON.parse(rawText) as T };
    } catch {
      lastError = `Gemini (${model}) returned non-JSON output.`;
    }
  }

  return { data: null, errorReason: lastError };
}

function formatSubgraphContext(nodes: CodeNode[], graph: RepoGraph): string {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const relevantEdges = graph.edges
    .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
    .map((e) => `${e.source} --[${e.type}]--> ${e.target}`);

  const nodeBlocks = nodes
    .map(
      (n) =>
        `### FILE: ${n.id} (category: ${n.category}, inDegree: ${n.inDegree}, outDegree: ${n.outDegree})\nExports: ${n.exports.join(", ") || "none"}\nSymbols: ${n.symbols.join(", ") || "none"}\n\`\`\`\n${n.snippet}\n\`\`\``
    )
    .join("\n\n");

  return `GRAPH EDGES IN SUBGRAPH:\n${relevantEdges.join("\n") || "None"}\n\nFILES:\n${nodeBlocks}`;
}

export async function runGraphRagQuery(
  graph: RepoGraph,
  question: string
): Promise<GraphQueryResponse> {
  const subgraphNodes = traverseNeighborhood(graph, question, 12);
  const context = formatSubgraphContext(subgraphNodes, graph);

  const prompt = `You are CodeAtlas AI, a senior software architect using a Graph-RAG knowledge graph (inspired by Graphify).
Repository: ${graph.metadata.owner}/${graph.metadata.repo}

User Question: "${question}"

Below is the 2-hop structural subgraph retrieved from the codebase knowledge graph:
${context}

Return a JSON object with this exact schema:
{
  "answer": "Clear, accurate architectural explanation citing exact file paths and symbol names from the subgraph.",
  "highlightedNodeIds": ["array of exact file paths from the subgraph that directly answer the question (2 to 6 files)"],
  "reasoningSteps": ["2 to 4 short bullet steps showing how data/control flows across those files"]
}`;

  const llmResult = await callGeminiJson<{
    answer: string;
    highlightedNodeIds: string[];
    reasoningSteps: string[];
  }>(prompt);
  const llm = llmResult.data;

  const validIds = new Set(graph.nodes.map((n) => n.id));

  if (llm && llm.answer) {
    const filteredHighlights = (llm.highlightedNodeIds || []).filter((id) =>
      validIds.has(id)
    );
    return {
      answer: llm.answer,
      highlightedNodeIds:
        filteredHighlights.length > 0
          ? filteredHighlights
          : subgraphNodes.slice(0, 4).map((n) => n.id),
      reasoningSteps: llm.reasoningSteps || [],
      subgraphNodeCount: subgraphNodes.length,
      mode: "gemini",
    };
  }

  // Deterministic Graph-RAG fallback when GEMINI_API_KEY is not configured
  const topNodes = subgraphNodes.slice(0, 4);
  return {
    answer: `Graph-RAG traversed ${subgraphNodes.length} structurally connected files for "${question}". The primary entry/hub files involved are ${topNodes
      .map((n) => `\`${n.id}\``)
      .join(", ")}.${llmResult.errorReason ? `\n\nNote: ${llmResult.errorReason}` : ""}`,
    highlightedNodeIds: topNodes.map((n) => n.id),
    reasoningSteps: topNodes.map(
      (n) =>
        `${n.id} (${n.category}) — exports [${n.exports.slice(0, 3).join(", ") || "module"}] with ${n.inDegree} incoming dependents`
    ),
    subgraphNodeCount: subgraphNodes.length,
    mode: "deterministic-fallback",
    fallbackReason: llmResult.errorReason,
  };
}

export async function runBlastRadiusAnalysis(
  graph: RepoGraph,
  targetNodeId: string
): Promise<ImpactAnalysisResponse> {
  const targetNode = graph.nodes.find((n) => n.id === targetNodeId);
  if (!targetNode) {
    throw new Error(`Node ${targetNodeId} not found in graph.`);
  }

  const { directDependents, transitiveDependents } = computeBlastRadius(
    graph,
    targetNodeId
  );

  const riskLevel: ImpactAnalysisResponse["riskLevel"] =
    transitiveDependents.length >= 6
      ? "CRITICAL"
      : transitiveDependents.length >= 3
        ? "HIGH"
        : transitiveDependents.length >= 1
          ? "MEDIUM"
          : "LOW";

  const affectedNodes = graph.nodes.filter(
    (n) => n.id === targetNodeId || transitiveDependents.includes(n.id)
  );
  const context = formatSubgraphContext(affectedNodes.slice(0, 12), graph);

  const prompt = `You are CodeAtlas AI performing a Blast-Radius Impact Analysis.
Target file being modified: "${targetNodeId}"
Direct dependents (${directDependents.length}): ${directDependents.join(", ") || "None"}
Total transitive dependents (${transitiveDependents.length}): ${transitiveDependents.join(", ") || "None"}
Computed structural risk level: ${riskLevel}

Subgraph Context:
${context}

Return a JSON object with this exact schema:
{
  "summary": "2-3 sentence summary of what breaks or is affected if ${targetNodeId} changes.",
  "breakingRisks": ["2 to 4 specific breaking risks referencing actual exported symbols or dependent files"],
  "refactorChecklist": ["3 to 4 actionable verification/refactor steps before merging"]
}`;

  const llmResult = await callGeminiJson<{
    summary: string;
    breakingRisks: string[];
    refactorChecklist: string[];
  }>(prompt);
  const llm = llmResult.data;

  const highlightedNodeIds = [targetNodeId, ...transitiveDependents];

  if (llm && llm.summary) {
    return {
      targetNodeId,
      directDependents,
      transitiveDependents,
      riskLevel,
      summary: llm.summary,
      breakingRisks: llm.breakingRisks || [],
      refactorChecklist: llm.refactorChecklist || [],
      highlightedNodeIds,
      mode: "gemini",
    };
  }

  return {
    targetNodeId,
    directDependents,
    transitiveDependents,
    riskLevel,
    summary:
      transitiveDependents.length === 0
        ? `\`${targetNodeId}\` is a leaf module with 0 downstream dependents, making changes relatively isolated.`
        : `Modifying \`${targetNodeId}\` directly impacts ${directDependents.length} file(s) and transitively reaches ${transitiveDependents.length} file(s) across the dependency graph.`,
    breakingRisks: [
      `Exported symbols (${targetNode.exports.join(", ") || "default"}) are consumed by ${directDependents.length} direct dependent(s).`,
      ...(transitiveDependents.length > 0
        ? [`Downstream propagation reaches: ${transitiveDependents.slice(0, 4).join(", ")}`]
        : []),
    ],
    refactorChecklist: [
      `Audit all callers of ${targetNode.exports.slice(0, 3).join(", ") || targetNode.label}.`,
      "Run TypeScript type-checking and integration tests on dependent routes.",
      "Verify backward compatibility if API/model signatures changed.",
    ],
    highlightedNodeIds,
    mode: "deterministic-fallback",
  };
}
