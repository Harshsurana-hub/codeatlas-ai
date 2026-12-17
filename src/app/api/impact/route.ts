import { NextResponse } from "next/server";
import { runBlastRadiusAnalysis } from "@/lib/gemini";
import { saveAnalysisRecord } from "@/lib/supabase";
import { RepoGraph } from "@/types/graph";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const graph = body?.graph as RepoGraph | undefined;
    const nodeId = typeof body?.nodeId === "string" ? body.nodeId.trim() : "";
    const repoId = typeof body?.repoId === "string" ? body.repoId : null;

    if (!graph || !Array.isArray(graph.nodes) || !nodeId) {
      return NextResponse.json(
        { error: "Both graph data and target nodeId are required." },
        { status: 400 }
      );
    }

    const result = await runBlastRadiusAnalysis(graph, nodeId);
    await saveAnalysisRecord({
      repoId,
      kind: "impact",
      prompt: nodeId,
      result,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Blast-radius analysis failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
