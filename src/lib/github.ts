import { RepoMetadata } from "@/types/graph";

export interface FetchedFile {
  path: string;
  content: string;
}

export interface FetchedRepoBundle {
  metadata: RepoMetadata;
  files: FetchedFile[];
}

const SUPPORTED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".py",
  ".go",
]);

const IGNORED_PATH_SEGMENTS = [
  "node_modules/",
  ".next/",
  "dist/",
  "build/",
  ".git/",
  "coverage/",
  "__pycache__/",
  ".venv/",
  "vendor/",
  ".test.",
  ".spec.",
];

const MAX_FILES = 45;
const MAX_FILE_BYTES = 28_000;

export function parseGitHubUrl(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const match = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\/.*)?$/i
  );
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

function getExtension(filePath: string): string {
  const idx = filePath.lastIndexOf(".");
  return idx === -1 ? "" : filePath.slice(idx).toLowerCase();
}

function isRelevantSourceFile(filePath: string, size?: number): boolean {
  if (size && size > MAX_FILE_BYTES) return false;
  if (IGNORED_PATH_SEGMENTS.some((seg) => filePath.includes(seg))) return false;
  const ext = getExtension(filePath);
  return SUPPORTED_EXTENSIONS.has(ext);
}

function scoreFilePriority(filePath: string): number {
  let score = 0;
  if (filePath.startsWith("src/")) score += 20;
  if (filePath.includes("/api/") || filePath.includes("route.")) score += 15;
  if (filePath.includes("/lib/") || filePath.includes("/utils/")) score += 12;
  if (filePath.includes("/components/")) score += 10;
  if (filePath.includes("index.") || filePath.includes("page.") || filePath.includes("app.")) score += 8;
  // Prefer shallower files first when trimming large repos
  const depth = filePath.split("/").length;
  score -= depth * 2;
  return score;
}

export async function fetchGitHubRepo(repoUrl: string): Promise<FetchedRepoBundle> {
  const parsed = parseGitHubUrl(repoUrl);
  if (!parsed) {
    throw new Error("Please enter a valid public GitHub repository URL (e.g., https://github.com/vercel/next.js).");
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "CodeAtlas-AI",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const repoRes = await fetch(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, {
    headers,
    cache: "no-store",
  });

  if (!repoRes.ok) {
    if (repoRes.status === 404) {
      throw new Error("Repository not found. Make sure it is a public GitHub repository.");
    }
    if (repoRes.status === 403) {
      throw new Error("GitHub API rate limit reached. Add GITHUB_TOKEN in .env.local or try the built-in Demo Repo.");
    }
    throw new Error(`GitHub API error (${repoRes.status}).`);
  }

  const repoJson = await repoRes.json();
  const defaultBranch: string = repoJson.default_branch || "main";

  const treeRes = await fetch(
    `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${defaultBranch}?recursive=1`,
    { headers, cache: "no-store" }
  );

  if (!treeRes.ok) {
    throw new Error(`Could not read repository file tree (${treeRes.status}).`);
  }

  const treeJson = await treeRes.json();
  const candidates: { path: string; size?: number }[] = (treeJson.tree || [])
    .filter((item: { type: string; path: string; size?: number }) =>
      item.type === "blob" && isRelevantSourceFile(item.path, item.size)
    )
    .sort(
      (a: { path: string }, b: { path: string }) =>
        scoreFilePriority(b.path) - scoreFilePriority(a.path)
    )
    .slice(0, MAX_FILES);

  if (candidates.length === 0) {
    throw new Error("No supported TypeScript, JavaScript, Python, or Go source files were found in this repository.");
  }

  const files: FetchedFile[] = [];
  const batchSize = 10;

  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates.slice(i, i + batchSize);
    const fetchedBatch = await Promise.all(
      batch.map(async (item) => {
        const rawUrl = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${defaultBranch}/${item.path}`;
        const res = await fetch(rawUrl, { headers: process.env.GITHUB_TOKEN ? { Authorization: headers.Authorization } : undefined });
        if (!res.ok) return null;
        const content = await res.text();
        return { path: item.path, content };
      })
    );
    for (const f of fetchedBatch) {
      if (f) files.push(f);
    }
  }

  return {
    metadata: {
      owner: parsed.owner,
      repo: parsed.repo,
      branch: defaultBranch,
      url: `https://github.com/${parsed.owner}/${parsed.repo}`,
      description: repoJson.description || "GitHub repository analyzed by CodeAtlas AI",
      stars: repoJson.stargazers_count,
      language: repoJson.language,
    },
    files,
  };
}

export function getDemoRepoBundle(): FetchedRepoBundle {
  return {
    metadata: {
      owner: "codeatlas-demo",
      repo: "saas-auth-billing-api",
      branch: "main",
      url: "https://github.com/codeatlas-demo/saas-auth-billing-api",
      description: "Full-stack SaaS starter with JWT authentication, RBAC middleware, Stripe billing webhooks, and PostgreSQL.",
      stars: 1420,
      language: "TypeScript",
    },
    files: [
      {
        path: "src/app/page.tsx",
        content: `import { Navbar } from "../components/Navbar";
import { DashboardStats } from "../components/DashboardStats";
import { getCurrentUser } from "../lib/auth";

export default async function HomePage() {
  const user = await getCurrentUser();
  return (
    <main>
      <Navbar user={user} />
      <DashboardStats userId={user?.id} />
    </main>
  );
}`,
      },
      {
        path: "src/components/Navbar.tsx",
        content: `import { signOut } from "../lib/auth";
import { UserBadge } from "./UserBadge";

export function Navbar({ user }: { user: { id: string; email: string } | null }) {
  return (
    <header>
      <span>SaaS Starter</span>
      {user ? <UserBadge email={user.email} onSignOut={signOut} /> : null}
    </header>
  );
}`,
      },
      {
        path: "src/components/UserBadge.tsx",
        content: `export function UserBadge({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <div>
      <span>{email}</span>
      <button onClick={onSignOut}>Sign out</button>
    </div>
  );
}`,
      },
      {
        path: "src/components/DashboardStats.tsx",
        content: `import { fetchSubscription } from "../lib/billing";

export async function DashboardStats({ userId }: { userId?: string }) {
  const sub = userId ? await fetchSubscription(userId) : null;
  return <section>Plan: {sub?.plan ?? "Free"}</section>;
}`,
      },
      {
        path: "src/app/api/auth/login/route.ts",
        content: `import { verifyPassword, signSessionToken } from "../../../../lib/auth";
import { findUserByEmail } from "../../../../models/user";
import { rateLimit } from "../../../../lib/rate-limit";

export async function POST(req: Request) {
  await rateLimit(req);
  const { email, password } = await req.json();
  const user = await findUserByEmail(email);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return Response.json({ error: "Invalid credentials" }, { status: 401 });
  }
  const token = await signSessionToken(user);
  return Response.json({ token });
}`,
      },
      {
        path: "src/app/api/billing/webhook/route.ts",
        content: `import { verifyStripeSignature, syncSubscriptionStatus } from "../../../../lib/billing";
import { updateUserPlan } from "../../../../models/user";

export async function POST(req: Request) {
  const event = await verifyStripeSignature(req);
  const status = await syncSubscriptionStatus(event);
  await updateUserPlan(status.userId, status.plan);
  return Response.json({ received: true });
}`,
      },
      {
        path: "src/lib/auth.ts",
        content: `import { db } from "./db";
import { findUserById } from "../models/user";

export async function getCurrentUser() {
  return findUserById("demo-user");
}

export async function verifyPassword(raw: string, hash: string) {
  return raw.length > 0 && hash.length > 0;
}

export async function signSessionToken(user: { id: string; role: string }) {
  return \`jwt.\${user.id}.\${user.role}\`;
}

export async function signOut() {
  await db.query("DELETE FROM sessions");
}`,
      },
      {
        path: "src/lib/billing.ts",
        content: `import { db } from "./db";

export async function fetchSubscription(userId: string) {
  return db.query("SELECT * FROM subscriptions WHERE user_id = $1", [userId]);
}

export async function verifyStripeSignature(req: Request) {
  return { type: "checkout.session.completed", data: await req.json() };
}

export async function syncSubscriptionStatus(event: { type: string; data: { userId?: string; plan?: string } }) {
  return { userId: event.data.userId ?? "1", plan: event.data.plan ?? "pro" };
}`,
      },
      {
        path: "src/lib/rate-limit.ts",
        content: `import { env } from "./config";

export async function rateLimit(req: Request) {
  const limit = env.RATE_LIMIT_MAX;
  return { allowed: true, limit, url: req.url };
}`,
      },
      {
        path: "src/lib/db.ts",
        content: `import { env } from "./config";

export const db = {
  async query(sql: string, params?: unknown[]) {
    return { sql, params, url: env.DATABASE_URL };
  },
};`,
      },
      {
        path: "src/models/user.ts",
        content: `import { db } from "../lib/db";

export interface UserRecord {
  id: string;
  email: string;
  role: "admin" | "member";
  passwordHash: string;
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  await db.query("SELECT * FROM users WHERE email = $1", [email]);
  return null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  await db.query("SELECT * FROM users WHERE id = $1", [id]);
  return null;
}

export async function updateUserPlan(userId: string, plan: string) {
  await db.query("UPDATE users SET plan = $1 WHERE id = $2", [plan, userId]);
}`,
      },
      {
        path: "src/lib/config.ts",
        content: `export const env = {
  DATABASE_URL: process.env.DATABASE_URL ?? "postgres://localhost:5432/app",
  JWT_SECRET: process.env.JWT_SECRET ?? "dev-secret",
  RATE_LIMIT_MAX: 60,
};`,
      },
    ],
  };
}
