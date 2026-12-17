import { WorkspaceApp } from "@/components/WorkspaceApp";
import { getDemoRepoBundle } from "@/lib/github";
import { buildRepoGraph } from "@/lib/graph-parser";

export default function Home() {
  const initialGraph = buildRepoGraph(getDemoRepoBundle());
  return <WorkspaceApp initialGraph={initialGraph} />;
}
