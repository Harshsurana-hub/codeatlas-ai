import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { RepoGraph, SavedRepoSummary } from "@/types/graph";

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  );
}

function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (cachedClient) return cachedClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  cachedClient = createClient(url, key, {
    auth: { persistSession: false },
  });
  return cachedClient;
}

export async function saveRepoGraph(graph: RepoGraph): Promise<string | null> {
  const client = getSupabase();
  if (!client) return null;

  const { data, error } = await client
    .from("repos")
    .insert({
      repo_url: graph.metadata.url,
      owner: graph.metadata.owner,
      repo_name: graph.metadata.repo,
      node_count: graph.stats.totalFiles,
      edge_count: graph.stats.totalEdges,
      graph_json: graph,
    })
    .select("id")
    .single();

  if (error) {
    console.error("Supabase saveRepoGraph error:", error.message);
    return null;
  }
  return data?.id ?? null;
}

export async function listSavedRepos(): Promise<SavedRepoSummary[]> {
  const client = getSupabase();
  if (!client) return [];

  const { data, error } = await client
    .from("repos")
    .select("id, repo_url, owner, repo_name, node_count, edge_count, created_at")
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    console.error("Supabase listSavedRepos error:", error.message);
    return [];
  }
  return (data as SavedRepoSummary[]) || [];
}

export async function getRepoGraphById(id: string): Promise<RepoGraph | null> {
  const client = getSupabase();
  if (!client) return null;

  const { data, error } = await client
    .from("repos")
    .select("graph_json")
    .eq("id", id)
    .single();

  if (error) {
    console.error("Supabase getRepoGraphById error:", error.message);
    return null;
  }
  return (data?.graph_json as RepoGraph) || null;
}

export async function saveAnalysisRecord(params: {
  repoId?: string | null;
  kind: "query" | "impact";
  prompt: string;
  result: unknown;
}): Promise<void> {
  const client = getSupabase();
  if (!client || !params.repoId) return;

  const { error } = await client.from("analyses").insert({
    repo_id: params.repoId,
    kind: params.kind,
    prompt: params.prompt,
    result_json: params.result,
  });

  if (error) {
    console.error("Supabase saveAnalysisRecord error:", error.message);
  }
}
