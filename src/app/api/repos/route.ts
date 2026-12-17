import { NextResponse } from "next/server";
import {
  getRepoGraphById,
  isSupabaseConfigured,
  listSavedRepos,
} from "@/lib/supabase";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      configured: false,
      repos: [],
      graph: null,
    });
  }

  if (id) {
    const graph = await getRepoGraphById(id);
    if (!graph) {
      return NextResponse.json({ error: "Saved repository not found." }, { status: 404 });
    }
    return NextResponse.json({ configured: true, graph });
  }

  const repos = await listSavedRepos();
  return NextResponse.json({ configured: true, repos });
}
