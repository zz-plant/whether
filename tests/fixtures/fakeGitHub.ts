import { GitHubRepoClient, fromBase64Utf8, toBase64Utf8 } from "../../lib/github/repoClient";
import { PUBLISHED_BRIEFS_FILE_PATH } from "../../lib/report/brief/publishedBriefPullRequest";

/** Enough of GitHub's REST API, in memory, to land the archive behind a pull request. */
export class FakeGitHub {
  calls: Array<{ method: string; path: string; body?: Record<string, unknown> }> = [];
  branches = new Map<string, string>([["main", "sha-main-000"]]);
  files = new Map<string, { sha: string; content: string }>();
  openPulls: Array<{ number: number; head: string; html_url: string }> = [];
  /** Pull requests closed without merging, or merged. */
  closedPulls: Array<{ number: number; head: string; html_url: string; merged: boolean }> = [];
  /** How Cloudflare's build of a commit ends. Null is a build that never started. */
  buildOf: (sha: string) => string | null = () => "success";
  private blobs: string[] = [];

  constructor(mainFileContent: string) {
    this.files.set(`main:${PUBLISHED_BRIEFS_FILE_PATH}`, { sha: "sha-file-main", content: mainFileContent });
  }

  readonly fetcher: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const method = init?.method ?? "GET";
    const path = url.pathname.replace("/repos/zz-plant/whether", "") + url.search;
    const body: Record<string, unknown> | undefined = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    this.calls.push({ method, path, body });

    const json = (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status });

    if (method === "GET" && path.startsWith("/git/ref/heads/")) {
      const branch = decodeURIComponent(path.slice("/git/ref/heads/".length));
      const sha = this.branches.get(branch);
      return sha ? json({ object: { sha } }) : json({ message: "Not Found" }, 404);
    }
    if (method === "POST" && path === "/git/refs") {
      const branch = String(body?.ref).replace("refs/heads/", "");
      this.branches.set(branch, `sha-${branch}`);
      const file = this.files.get(`main:${PUBLISHED_BRIEFS_FILE_PATH}`);
      if (file) this.files.set(`${branch}:${PUBLISHED_BRIEFS_FILE_PATH}`, file);
      return json({ ref: body?.ref }, 201);
    }
    if (path.startsWith("/contents/")) {
      const filePath = decodeURIComponent(path.slice("/contents/".length).split("?")[0] ?? "");
      if (method === "GET") {
        const ref = url.searchParams.get("ref") ?? "main";
        const file = this.files.get(`${ref}:${filePath}`);
        return file ? json({ sha: file.sha, content: toBase64Utf8(file.content) }) : json({ message: "Not Found" }, 404);
      }
      if (method === "PUT") {
        const branch = String(body?.branch);
        this.files.set(`${branch}:${filePath}`, { sha: `sha-${branch}-file`, content: fromBase64Utf8(String(body?.content)) });
        return json({ content: { sha: `sha-${branch}-file` } }, 201);
      }
    }
    /* One data file, so a commit is that file's text: blob, tree and commit are the same index. */
    if (method === "GET" && path.startsWith("/git/commits/")) {
      const sha = path.slice("/git/commits/".length);
      return json({ sha, tree: { sha: `tree-${sha}` } });
    }
    if (method === "POST" && path === "/git/blobs") {
      this.blobs.push(String(body?.content));
      return json({ sha: `blob-${this.blobs.length}` }, 201);
    }
    if (method === "POST" && path === "/git/trees") return json({ sha: `tree-${this.blobs.length}` }, 201);
    if (method === "POST" && path === "/git/commits") return json({ sha: `sha-commit-${this.blobs.length}` }, 201);
    if (method === "PATCH" && path.startsWith("/git/refs/heads/")) {
      const branch = decodeURIComponent(path.slice("/git/refs/heads/".length));
      const sha = String(body?.sha);
      this.branches.set(branch, sha);
      this.files.set(`${branch}:${PUBLISHED_BRIEFS_FILE_PATH}`, { sha: `file-${sha}`, content: this.blobs.at(-1) ?? "" });
      return json({ object: { sha } });
    }
    const pullPath = /^\/pulls\/(\d+)(\/files|\/merge)?(?:\?|$)/.exec(path);
    if (pullPath) {
      const number = Number(pullPath[1]);
      const open = this.openPulls.find((pull) => pull.number === number);
      const pull = open ?? this.closedPulls.find((closed) => closed.number === number);
      if (!pull) return json({ message: "Not Found" }, 404);
      const sha = this.branches.get(pull.head);
      if (pullPath[2] === "/files") return json([{ filename: PUBLISHED_BRIEFS_FILE_PATH }]);
      if (pullPath[2] === "/merge") {
        if (!open || body?.sha !== sha) return json({ message: "Head branch was modified" }, 409);
        const file = this.files.get(`${pull.head}:${PUBLISHED_BRIEFS_FILE_PATH}`);
        if (file) this.files.set(`main:${PUBLISHED_BRIEFS_FILE_PATH}`, file);
        this.openPulls = this.openPulls.filter((other) => other !== open);
        this.closedPulls.push({ ...open, merged: true });
        return json({ merged: true });
      }
      return json({ ...pull, state: open ? "open" : "closed", merged: !open && this.closedPulls.some((closed) => closed === pull && closed.merged), head: { sha } });
    }
    const checkRunsPath = /^\/commits\/([^/]+)\/check-runs/.exec(path);
    if (checkRunsPath) {
      const conclusion = this.buildOf(checkRunsPath[1] ?? "");
      const run = { name: "Workers Builds: whether", status: "completed", conclusion, app: { slug: "cloudflare-workers-and-pages" } };
      return json({ check_runs: conclusion === null ? [] : [run] });
    }
    if (method === "GET" && path.startsWith("/pulls?")) {
      const head = url.searchParams.get("head") ?? "";
      const pulls = url.searchParams.get("state") === "closed" ? this.closedPulls : this.openPulls;
      return json(pulls.filter((pull) => `zz-plant:${pull.head}` === head));
    }
    if (method === "POST" && path === "/pulls") {
      const number = this.openPulls.length + this.closedPulls.length + 1;
      const pull = { number, head: String(body?.head), html_url: `https://github.com/zz-plant/whether/pull/${number}` };
      this.openPulls.push(pull);
      return json(pull, 201);
    }
    return json({ message: `no fake for ${method} ${path}` }, 500);
  };

  client() {
    return new GitHubRepoClient({ token: "ghp_test_token", repository: "zz-plant/whether", fetcher: this.fetcher });
  }
}
