# CodeAtlas AI — Visual Codebase Knowledge Graph & Graph-RAG Explorer

> **Assignment-8: AI-Powered Startup Replication Challenge**
> Inspired by **Graphify (Y Combinator Summer 2026)**

---

## 1. Product Overview

**CodeAtlas AI** is a full-stack AI developer tool that turns any public GitHub repository into an **interactive, queryable codebase knowledge graph**. Instead of reading hundreds of files manually or relying on flat vector-search chunks, developers can visually explore module dependencies, ask **Graph-RAG** architectural questions that highlight exact files on the canvas, and run **Blast-Radius Impact Analysis** before refactoring critical modules.

---

## 2. Problem Statement

Modern codebases are too large for developers (and AI assistants) to hold in working memory:
- **Context & Token Waste:** AI coding tools repeatedly `grep` and re-read files across sessions because they lack persistent structural awareness.
- **Limitations of Flat Vector RAG:** Traditional RAG splits code into disconnected text chunks, losing critical structural relationships such as *who imports whom*, *which modules are architectural hubs*, and *what breaks if a shared helper changes*.
- **Slow Onboarding & Risky Refactors:** New engineers and reviewers struggle to trace end-to-end flows and downstream dependencies across unfamiliar repositories.

---

## 3. Startup Inspiration & Funding Reference

- **Startup:** **Graphify** (`graphify.dev` / Y Combinator)
- **Batch & Backing:** **Y Combinator Summer 2026 (YC S26)** — backed within the last 6 months (H2 2026).
- **Target Audience:** Software engineering teams, solo developers, and AI-assisted engineers using coding agents.
- **Business Model:** Open-source core developer CLI/MCP engine paired with team/enterprise cloud collaboration, persistent indexing, and hosted integrations.
- **How CodeAtlas AI Differs (Originality):** While Graphify focuses on a local CLI/MCP skill for terminal coding agents, **CodeAtlas AI** is an original **browser-based visual architecture explorer** built for human engineers and code reviewers—featuring interactive DAG visualization, live Graph-RAG node highlighting, and deterministic Blast-Radius risk scoring.

---

## 4. Open-Source Repository Reference & License

- **Open-Source Inspiration:** [`Graphify-Labs/graphify`](https://github.com/Graphify-Labs/graphify) (viral open-source codebase knowledge graph for AI coding assistants, 100K+ GitHub stars in 2026).
- **Related Ecosystem:** React Flow (`@xyflow/react`), Dagre graph layout, GitHub REST API, and Supabase.
- **Project License:** MIT License.

---

## 5. Features & Screenshots

- **One-Click GitHub Repo Ingestion:** Paste any public GitHub repository URL (or load the built-in SaaS starter Demo Repo) to parse files, exports, functions, classes, and import edges.
- **Interactive Knowledge Graph Canvas:** Auto-laid-out hierarchical DAG powered by React Flow + Dagre with category color-coding (`app`, `api`, `components`, `lib`, `models`), zoom/pan, minimap, and animated dependency edges.
- **Graph-RAG Architecture Assistant:** Performs a 2-hop BFS traversal over the knowledge graph and uses **Gemini 2.5 Flash** to answer architectural questions while highlighting cited nodes directly on the canvas.
- **Blast-Radius Impact Analyzer:** Click any file node to trace all direct and transitive reverse-dependents, compute a structural risk tier (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL`), and generate AI breaking-change warnings + a refactor checklist.
- **Supabase Persistence:** Saves analyzed repository graphs and AI reports to PostgreSQL (`repos` and `analyses` tables) with a history switcher.

> **Screenshots:** Add screenshots of your deployed app here before submission:
> - `docs/screenshot-graph.png` (Interactive Knowledge Graph)
> - `docs/screenshot-graphrag.png` (Graph-RAG Q&A with highlighted nodes)
> - `docs/screenshot-blast-radius.png` (Blast-Radius Impact Analysis)

---

## 6. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS |
| **Graph Visualization** | `@xyflow/react` (React Flow) + `dagre` automatic DAG layout |
| **Backend** | Next.js Route Handlers (`/api/ingest`, `/api/query`, `/api/impact`, `/api/repos`) |
| **Database** | Supabase (PostgreSQL with `jsonb` graph storage) |
| **AI / Graph-RAG** | Google Gemini 2.5 Flash API (structured JSON output) + custom BFS Graph-RAG |
| **Deployment** | Vercel + Personal Portfolio Domain |

---

## 7. AI Implementation Details

CodeAtlas AI implements a **two-stage Graph-RAG pipeline** instead of naive full-repo prompting or flat vector embeddings:

1. **Static AST & Dependency Graph Construction (`src/lib/graph-parser.ts`):**
   - Extracts module exports, function/class symbols, and relative/aliased imports (`./`, `../`, `@/`).
   - Builds a directed graph `G = (V, E)` where vertices `V` are source files and edges `E` represent `imports` dependencies, computing `inDegree` (hub score) and `outDegree`.
2. **2-Hop Neighborhood Retrieval (`traverseNeighborhood`):**
   - Scores candidate seed nodes against the user's query using path, symbol, and hub weights.
   - Runs a **2-hop Breadth-First Search (BFS)** to extract only the structurally connected subgraph (up to 12 nodes + edges) and sends that compact context to **Gemini 2.5 Flash** with `responseMimeType: "application/json"`.
3. **Deterministic Blast-Radius + AI Risk Synthesis (`computeBlastRadius`):**
   - Walks reverse dependency edges (`target <- source`) to find every direct and transitive file affected by modifying a target module, then uses Gemini to summarize symbol-level breaking risks and a verification checklist.

---

## 8. Installation Instructions

### Prerequisites
- Node.js 20+
- Free [Google AI Studio API Key](https://aistudio.google.com/apikey) (`GEMINI_API_KEY`)
- Optional: Free [Supabase](https://supabase.com) project for PostgreSQL persistence

### Local Setup
```bash
git clone https://github.com/YOUR_USERNAME/codeatlas-ai.git
cd codeatlas-ai
npm install
cp .env.example .env.local
```

Add your keys to `.env.local`:
```env
GEMINI_API_KEY=your_gemini_api_key
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
```

Run the SQL in `supabase/schema.sql` inside your Supabase SQL Editor, then start the dev server:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## 9. Live Deployment & Portfolio Links

- **Live App (Vercel):** https://codeatlas-ai-gamma.vercel.app
- **GitHub Repository:** https://github.com/Harshsurana-hub/codeatlas-ai
- **Personal Portfolio Domain:** `https://YOURNAME.dev` *(deploy `portfolio/index.html` and connect your domain)*
- **YouTube Walkthrough (5–10 min):** `https://youtube.com/watch?v=YOUR_VIDEO_ID`

---

## 10. Future Scope

- Multi-language Tree-sitter WASM parsing (Rust, Java, C++, Go call-graphs at function-level granularity).
- GitHub OAuth for private repository analysis and automated Pull Request Blast-Radius comments via GitHub Actions.
- Side-by-side diff impact comparison between two branches.
