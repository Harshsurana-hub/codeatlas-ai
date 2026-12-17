import { NextResponse } from "next/server";
import { runGraphRagQuery } from "@/lib/gemini";
import { saveAnalysisRecord } from "@/lib/supabase";
import { RepoGraph } from "@/types/graph";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const graph = body?.graph as RepoGraph | undefined;
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    const repoId = typeof body?.repoId === "string" ? body.repoId : null;

    if (!graph || !Array.isArray(graph.nodes) || !question) {
      return NextResponse.json(
        { error: "Both graph data and a question are required." },
        { status: 400 }
      );
    }

    const result = await runGraphRagQuery(graph, question);
    await saveAnalysisRecord({
      repoId,
      kind: "query",
      prompt: question,
      result,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Graph-RAG query failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
