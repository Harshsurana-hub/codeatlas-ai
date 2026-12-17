import { NextResponse } from "next/server";
import { fetchGitHubRepo, getDemoRepoBundle } from "@/lib/github";
import { buildRepoGraph } from "@/lib/graph-parser";
import { isSupabaseConfigured, saveRepoGraph } from "@/lib/supabase";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const repoUrl = typeof body?.repoUrl === "string" ? body.repoUrl.trim() : "";
    const useDemo = Boolean(body?.demo);

    if (!useDemo && !repoUrl) {
      return NextResponse.json(
        { error: "Please provide a GitHub repository URL or load the Demo Repo." },
        { status: 400 }
      );
    }

    const bundle = useDemo ? getDemoRepoBundle() : await fetchGitHubRepo(repoUrl);
    const graph = buildRepoGraph(bundle);
    const repoId = await saveRepoGraph(graph);

    return NextResponse.json({
      repoId,
      graph,
      persisted: Boolean(repoId),
      supabaseConfigured: isSupabaseConfigured(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to analyze repository.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
