/**
 * The engine behind `scripts/agent-workflow.mjs`: keyword routing, the doctor report,
 * handoff packets and the repo index. What it knows about this repository — the task
 * profiles, the tool hints, where the lessons table and the skills live, the core
 * surfaces — is `scripts/agent-workflow.config.ts`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CORE_SURFACES,
  DEFAULT_PROFILE,
  DOC_SECTIONS,
  LESSONS_TABLE,
  PATH_PROFILE_HINTS,
  SKILLS_DIRECTORY,
  TASK_PROFILES,
  TOOL_HINTS,
} from "./agent-workflow.config.ts";
import { execOutput, execText, parseGitStatus } from "./exec.ts";
import { TASK_AREAS, type TaskArea } from "./agent-workflow.areas.ts";
import { findSimilarChanges, type SimilarChange } from "./similar-changes.ts";
import { normalizeText, phraseMatches, taskStems } from "./task-words.ts";
import { buildImportGraph, sourceToTestsMap, testsForChangedFiles } from "./test-changed.ts";
import { walkFiles } from "./walk-files.ts";

export type TaskProfile = {
  id: string;
  label: string;
  rationale: string;
  docs: string[];
  targets: string[];
  /** Repo-local skill names under `.claude/skills/`. */
  skills: string[];
  checks: string[];
  matchedKeywords?: string[];
  score?: number;
  task?: string;
  source?: string;
};

type RouteProfile = Pick<TaskProfile, "id" | "label" | "rationale" | "docs" | "targets" | "skills" | "checks">;

/** A command from `TOOL_HINTS` that the task's words matched. */
export type ToolHint = {
  id: string;
  command: string;
  why: string;
};

/** A routed task: its profile, plus what the task matched outside it. */
export type TaskRoute = TaskProfile & {
  /** Files the lessons table links for the task's topics. */
  lessons: string[];
  tools: ToolHint[];
  /** Tests that import the files the caller named, when it named any. */
  owningTests: string[];
  /** Sections of a long doc the task's words point at. */
  sections: Array<{ doc: string; section: string; title: string }>;
  /** The root and nested AGENTS.md files that govern the files the caller named or the areas matched. */
  agentGuides: string[];
  /** The parts of the site or repo the task's words name, best match first. */
  areas: Array<Pick<TaskArea, "id" | "label" | "tests">>;
  /** Past commits whose subjects read most like the task, with the files each changed. */
  similarChanges: SimilarChange[];
};

export type RepoIndex = {
  fileMap: {
    generatedAt: string;
    repoRoot: string;
    counts: {
      totalFiles: number;
      agentGuides: number;
      scripts: number;
      tests: number;
      skills: number;
    };
    categories: {
      rootAgents: string[];
      nestedAgents: string[];
      docsAgents: string[];
      scripts: string[];
      coreSurfaces: string[];
    };
    taskProfiles: RouteProfile[];
    toolHints: Array<ToolHint & { keywords: string[] }>;
  };
  skillsMap: {
    generatedAt: string;
    repoRoot: string;
    skills: Array<{ name: string; path: string }>;
  };
  testMap: {
    generatedAt: string;
    repoRoot: string;
    tests: string[];
    /** Source file → tests that import it, directly or one hop through another module. */
    sourceToTests: Record<string, string[]>;
  };
};

export type RepoIndexPaths = {
  fileMap: string;
  skillsMap: string;
  testMap: string;
};

export type DoctorReport = {
  repoRoot: string;
  branch: string;
  clean: boolean;
  changedFiles: Array<{ status: string; file: string }>;
  changedFileCount: number;
  relevantAgentFiles: string[];
  route: TaskRoute;
};

export type HandoffResult = {
  route: TaskRoute;
  skill: string;
  packet: {
    job: string;
    whyNow: string;
    doneWhen: string;
    outOfScope: string[];
    writeScope: string[];
    readAnchors: string[];
    constraints: string[];
    verification: string[];
    returnContract: string[];
  };
};

export type RepoIndexResult = {
  outputDirectory: string;
  paths: RepoIndexPaths;
  index: RepoIndex;
};

/** The checkout this library sits in: where the lessons table is read when no root is given. */
const LIBRARY_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Explicit so the order is code-unit order on every runtime, not the default's string coercion.
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const ROOT_AGENTS = "AGENTS.md";
const ARTIFACTS_AGENT_DIR = path.join("artifacts", "agent");
const INDEX_FILENAMES = {
  fileMap: "file-map.json",
  skillsMap: "skills-map.json",
  testMap: "test-map.json",
};
const SKIP_DIRECTORIES = new Set([
  ".cloudflare",
  ".git",
  ".next",
  ".wrangler",
  "artifacts",
  "dist",
  "node_modules",
  "out",
  // `.claude/worktrees/*` are gitignored full checkouts made for parallel agent sessions;
  // indexing them counted every file and nested AGENTS.md once per worktree.
  "worktrees",
]);

/** `.claude/skills/<name>/SKILL.md`, as a repo-relative path prefix. */
const SKILLS_PREFIX = `${SKILLS_DIRECTORY}/`;

function countMatches(text: string, keyword: string): number {
  if (!keyword) return 0;
  const normalizedKeyword = normalizeText(keyword);
  if (!normalizedKeyword) return 0;

  if (normalizedKeyword.includes(" ")) {
    return text.includes(normalizedKeyword) ? 2 : 0;
  }

  return text.includes(normalizedKeyword) ? 1 : 0;
}

function listTaskProfiles(): RouteProfile[] {
  return TASK_PROFILES.map((profile) => ({
    id: profile.id,
    label: profile.label,
    rationale: profile.rationale,
    docs: profile.docs,
    targets: profile.targets,
    skills: profile.skills,
    checks: profile.checks,
  }));
}

/** Splits a table cell on commas, keeping a quoted phrase ("green here, red there") whole. */
function splitTopics(cell: string): string[] {
  const topics: string[] = [];
  let current = "";
  let quoted = false;
  for (const character of cell) {
    if (character === '"') quoted = !quoted;
    if (character === "," && !quoted) {
      topics.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  topics.push(current);
  return topics.map((topic) => topic.replace(/"/g, "").trim()).filter(Boolean);
}

/**
 * The rows of the lessons table (`docs/agents/lessons/README.md`): each row's topics and the file it
 * links. Empty when the file or the heading is missing; the router then names no lessons.
 */
function readLessonsTable(repoRoot: string): Array<{ topics: string[]; file: string }> {
  let text: string;
  try {
    text = fs.readFileSync(path.join(repoRoot, LESSONS_TABLE.file), "utf8");
  } catch {
    return [];
  }

  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(LESSONS_TABLE.heading));
  if (start === -1) return [];

  const rows: Array<{ topics: string[]; file: string }> = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("#")) break;
    if (!line.startsWith("|")) continue;
    const [topics = "", read = ""] = line.split("|").slice(1, -1).map((cell) => cell.trim());
    const link = /\]\(([^)\s]+)\)/.exec(read)?.[1];
    if (!link || /^[a-z]+:/i.test(link)) continue;
    // Links are written relative to the table's own file, so the route can print a path
    // a reader can open from the repo root.
    const file = link.startsWith("/")
      ? link.slice(1)
      : path.posix.normalize(path.posix.join(path.posix.dirname(LESSONS_TABLE.file), link));
    if (file.startsWith("..")) continue;
    rows.push({ topics: splitTopics(topics), file });
  }
  return rows;
}

function matchLessons(task: string, repoRoot: string): string[] {
  const taskWords = taskStems(task);
  return unique(
    readLessonsTable(repoRoot)
      .filter((row) => row.topics.some((topic) => phraseMatches(taskWords, topic)))
      .map((row) => row.file),
  );
}

function matchTools(task: string): ToolHint[] {
  const taskWords = taskStems(task);
  return TOOL_HINTS.filter((hint) => hint.keywords.some((keyword) => phraseMatches(taskWords, keyword))).map(
    ({ id, command, why }) => ({ id, command, why }),
  );
}

const MAX_AREAS = 3;

/** The areas a task's words name. A longer phrase says more than a single word, so it counts for more. */
function matchAreas(task: string): TaskArea[] {
  const words = taskStems(task);
  return TASK_AREAS.map((area) => ({
    area,
    score: area.keywords
      .filter((keyword) => phraseMatches(words, keyword))
      .reduce((total, keyword) => total + keyword.split(" ").length ** 2, 0),
  }))
    .filter(({ score }) => score > 0)
    .toSorted((left, right) => right.score - left.score)
    .slice(0, MAX_AREAS)
    .map(({ area }) => area);
}

/** Each area's first file, then each one's second: two areas share the short list a reader opens. */
function areaTargets(areas: TaskArea[]): string[] {
  const depth = Math.max(0, ...areas.map((area) => area.targets.length));
  return unique(Array.from({ length: depth }, (_, index) => areas.map((area) => area.targets[index])).flat());
}

/** The sections of a long doc a task's words point at, so it reads 40 lines, not 900. */
function matchSections(task: string): Array<{ doc: string; section: string; title: string }> {
  const taskWords = taskStems(task);
  return DOC_SECTIONS.filter((entry) => entry.keywords.some((keyword) => phraseMatches(taskWords, keyword))).map(
    ({ doc, section, title }) => ({ doc, section, title }),
  );
}

/** Repo-relative, posix-normalized paths, dropping anything outside the repo. */
function normalizeInputPaths(repoRoot: string, inputPaths: string[]): string[] {
  return unique((inputPaths ?? []).map((value) => String(value ?? "").trim()).filter(Boolean))
    .map((value) => {
      const absolute = path.resolve(repoRoot, value);
      return isInsideRepo(repoRoot, absolute) ? relativeToRepo(repoRoot, absolute).replace(/\\/g, "/") : "";
    })
    .filter(Boolean);
}

/** The tests that own the given files, for a route that already knows what it will touch. */
function testsForPaths(repoRoot: string, paths: string[]): string[] {
  if (paths.length === 0) return [];
  // Direct importers: the route names what to run first, not every integration test that
  // reaches the file through a route. `test:changed -- --deep` widens it when needed.
  return testsForChangedFiles({ changedFiles: paths, graph: buildImportGraph({ repoRoot }), depth: 0 });
}

/** The profile whose path prefixes best match the files named; "" when none does. */
function profileForPaths(paths: string[]): string {
  const counts = new Map<string, number>();
  for (const file of paths) {
    const hint = PATH_PROFILE_HINTS.find(({ prefixes }) => prefixes.some((prefix) => file === prefix || file.startsWith(prefix)));
    if (hint) counts.set(hint.profile, (counts.get(hint.profile) ?? 0) + 1);
  }

  let best = "";
  let bestCount = 0;
  for (const hint of PATH_PROFILE_HINTS) {
    const count = counts.get(hint.profile) ?? 0;
    if (count > bestCount) {
      best = hint.profile;
      bestCount = count;
    }
  }
  return best;
}

/** What a task's words and files matched, whatever profile wins. */
type RouteFindings = Pick<TaskRoute, "lessons" | "tools" | "owningTests" | "sections" | "agentGuides" | "similarChanges"> & {
  task: string;
  source: string;
  areas: TaskArea[];
};

/** A route built from a profile, with the task-specific findings attached. */
function routeFromProfile(profile: RouteProfile, { areas, ...found }: RouteFindings): TaskRoute {
  // A route that knows the files can name the one command that checks them; one that knows the area, its tests.
  const areaTests = unique(areas.slice(0, 2).flatMap((area) => area.tests));
  const targeted = found.owningTests.length > 0
    ? ["bun run test:changed"]
    : areaTests.map((test) => `bun run test ${test}`);
  return {
    id: profile.id,
    label: profile.label,
    rationale: profile.rationale,
    docs: profile.docs,
    // Where the work is beats where this kind of work usually is.
    targets: areas.length > 0 ? areaTargets(areas) : profile.targets,
    skills: profile.skills,
    checks: unique([...targeted, ...profile.checks]),
    matchedKeywords: [],
    score: 0,
    ...found,
    areas: areas.map(({ id, label, tests }) => ({ id, label, tests })),
  };
}

const profileById = (id: string | undefined): RouteProfile | undefined => TASK_PROFILES.find((entry) => entry.id === id);

export function classifyTask(
  task: string,
  { repoRoot = LIBRARY_REPO_ROOT, inputPaths = [] }: { repoRoot?: string; inputPaths?: string[] } = {},
): TaskRoute {
  const normalizedTask = normalizeText(task);
  const paths = normalizeInputPaths(repoRoot, inputPaths);
  const areas = matchAreas(task);
  const guided = [...paths, ...areaTargets(areas)];
  const found: Omit<RouteFindings, "source"> = {
    task: normalizedTask ? task : "",
    lessons: matchLessons(task, repoRoot),
    tools: matchTools(task),
    owningTests: testsForPaths(repoRoot, paths),
    sections: matchSections(task),
    agentGuides: guided.length > 0 ? findRelevantAgentFiles(repoRoot, guided) : [],
    areas,
    similarChanges: findSimilarChanges(task, repoRoot),
  };
  const pathProfile = profileById(profileForPaths(paths));

  const scored = TASK_PROFILES.map((profile) => {
    const matchedKeywords = profile.keywords.filter((keyword) => countMatches(normalizedTask, keyword) > 0);
    const score = matchedKeywords.reduce((total, keyword) => total + countMatches(normalizedTask, keyword), 0);
    return { profile, matchedKeywords, score };
  }).sort((left, right) => right.score - left.score);
  const winner = scored[0];

  if (!winner || winner.score === 0) {
    if (pathProfile) return routeFromProfile(pathProfile, { ...found, source: "path-router" });
    return routeFromProfile(profileById(areas[0]?.profile) ?? DEFAULT_PROFILE, { ...found, source: areas.length > 0 ? "area-router" : "keyword-router" });
  }

  // A weak keyword match ("fix", "bug") should not outvote the files the task names:
  // `agent:route --changed "fix a bug"` in lib/report/ is a product-UI change.
  const outvoted = pathProfile && winner.score <= 2 && pathProfile.id !== winner.profile.id;
  return {
    ...routeFromProfile(outvoted ? pathProfile : winner.profile, { ...found, source: outvoted ? "path-router" : "keyword-router" }),
    matchedKeywords: winner.matchedKeywords,
    score: winner.score,
  };
}

function unique(values: Array<string | null | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function relativeToRepo(repoRoot: string, candidatePath: string): string {
  const relativePath = path.relative(repoRoot, candidatePath);
  if (!relativePath || relativePath === "") return ".";
  return relativePath;
}

function isInsideRepo(repoRoot: string, candidatePath: string): boolean {
  const relativePath = path.relative(repoRoot, candidatePath);
  return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}

function resolveInputPaths(repoRoot: string, values: string[]): string[] {
  return unique(values.flatMap((value) => String(value ?? "").split(",")).map((value) => value.trim()).filter(Boolean)).map((value) => {
    const resolved = path.resolve(repoRoot, value);
    return isInsideRepo(repoRoot, resolved) ? resolved : null;
  }).filter((value): value is string => value !== null);
}

function findRelevantAgentFiles(repoRoot: string, inputPaths: string[] = []): string[] {
  const resolvedPaths = resolveInputPaths(repoRoot, inputPaths);
  const discovered = new Set<string>();

  const rootAgentsPath = path.join(repoRoot, ROOT_AGENTS);
  if (fs.existsSync(rootAgentsPath)) {
    discovered.add(ROOT_AGENTS);
  }

  for (const resolvedPath of resolvedPaths) {
    let currentDirectory = fs.statSync(resolvedPath, { throwIfNoEntry: false })?.isDirectory()
      ? resolvedPath
      : path.dirname(resolvedPath);

    while (isInsideRepo(repoRoot, currentDirectory)) {
      const candidate = path.join(currentDirectory, ROOT_AGENTS);
      if (fs.existsSync(candidate)) {
        discovered.add(relativeToRepo(repoRoot, candidate));
      }

      if (currentDirectory === repoRoot) break;
      currentDirectory = path.dirname(currentDirectory);
    }
  }

  return [...discovered].sort(byCodeUnit);
}

export function buildDoctorReport({
  repoRoot,
  task = "",
  inputPaths = [],
}: { repoRoot?: string; task?: string; inputPaths?: string[] } = {}): DoctorReport {
  const cwd = repoRoot ? path.resolve(repoRoot) : process.cwd();
  const branch = safeShell(() => execText("git", ["rev-parse", "--abbrev-ref", "HEAD"], cwd), "unknown");
  // Untrimmed: the first entry's leading space is its status column (see scripts/exec.ts).
  const statusOutput = safeShell(() => execOutput("git", ["status", "--porcelain"], cwd), "");
  const changedFiles = parseGitStatus(statusOutput).map(({ code, path: file }) => ({ status: code, file: file.trim() }));
  const relevantPaths = inputPaths.length > 0 ? inputPaths : changedFiles.map((entry) => entry.file);
  const route = classifyTask(task, { repoRoot: cwd, inputPaths: relevantPaths });
  const agentFiles = findRelevantAgentFiles(cwd, relevantPaths);

  return {
    repoRoot: cwd,
    branch,
    clean: changedFiles.length === 0,
    changedFiles,
    changedFileCount: changedFiles.length,
    relevantAgentFiles: agentFiles,
    route,
  };
}

function safeShell<T>(action: () => T, fallback: T): T {
  try {
    return action();
  } catch {
    return fallback;
  }
}

/*
 * The canonical skills directory, not a runtime mirror. This read `.codex/skills` until
 * 2026-10-06, so the two skills that existed only under `.claude/skills` (whether-ui-loop,
 * whether-ui-standards) could never be resolved for a handoff or appear in the index.
 */
function resolveSkillPath(repoRoot: string, skillName: string): string {
  if (!skillName) return "";
  const candidate = path.join(repoRoot, SKILLS_DIRECTORY, skillName, "SKILL.md");
  return fs.existsSync(candidate) ? relativeToRepo(repoRoot, candidate) : "";
}

const isSkillFile = (file: string): boolean => file.startsWith(SKILLS_PREFIX) && file.endsWith("/SKILL.md");

export function buildHandoffPacket({
  repoRoot,
  task = "",
  job = "",
  whyNow = "",
  doneWhen = "",
  outOfScope = [],
  writeScope = [],
  readAnchors = [],
  constraints = [],
  verification = [],
  skill = "",
}: {
  repoRoot?: string;
  task?: string;
  job?: string;
  whyNow?: string;
  doneWhen?: string;
  outOfScope?: string[];
  writeScope?: string[];
  readAnchors?: string[];
  constraints?: string[];
  verification?: string[];
  skill?: string;
} = {}): HandoffResult {
  const cwd = repoRoot ? path.resolve(repoRoot) : process.cwd();
  const route = classifyTask(task || job, { repoRoot: cwd });
  const skillPath = resolveSkillPath(cwd, skill);
  const mergedReadAnchors = unique([
    ...readAnchors,
    ...route.docs,
    ...route.sections.map((section) => `${section.doc} ${section.section} ${section.title}`),
    ...route.lessons,
    ...route.targets.slice(0, 2),
    skillPath,
  ]);
  const mergedConstraints = unique([
    ...constraints,
    skill ? `Preserve the ${skill} skill contract where applicable.` : "",
  ]);
  const mergedVerification = unique([
    ...verification,
    ...route.checks,
  ]);

  return {
    route,
    skill: skill || "",
    packet: {
      job: job || task || "Describe the exact delegated task.",
      whyNow: whyNow || "Tie this delegated task back to the current user request.",
      doneWhen: doneWhen || "State the observable completion condition.",
      outOfScope: outOfScope.length > 0 ? outOfScope : ["Do not expand scope or redesign adjacent surfaces."],
      writeScope: writeScope.length > 0 ? writeScope : ["Declare the exact files or directories this subagent may edit."],
      readAnchors: mergedReadAnchors,
      constraints: mergedConstraints.length > 0 ? mergedConstraints : ["Follow repo semantics in AGENTS.md and keep the change reviewable."],
      verification: mergedVerification,
      returnContract: [
        "Changed files.",
        "Commands run and outcomes.",
        "Open risks, drift, or follow-ups.",
      ],
    },
  };
}

/** Every file in the repo, repo-relative; symlinks are left out, as a `Dirent` walk leaves them. */
function walkRepoFiles(repoRoot: string): string[] {
  return walkFiles(repoRoot, {
    followSymlinks: false,
    skip: (name, isDirectory) => name.startsWith(".DS_Store") || (isDirectory && SKIP_DIRECTORIES.has(name)),
  }).map((file) => relativeToRepo(repoRoot, file));
}

function categorizeFiles(files: string[]): RepoIndex["fileMap"]["categories"] {
  return {
    rootAgents: files.filter((file) => file === "AGENTS.md"),
    nestedAgents: files.filter((file) => file.endsWith("/AGENTS.md")),
    docsAgents: files.filter((file) => file.startsWith("docs/agents/")),
    scripts: files.filter((file) => file.startsWith("scripts/")),
    coreSurfaces: files.filter((file) => CORE_SURFACES.includes(file)),
  };
}

function buildSkillRecords(files: string[]): Array<{ name: string; path: string }> {
  return files
    .filter(isSkillFile)
    .map((file) => ({
      name: file.slice(SKILLS_PREFIX.length).split("/")[0] ?? "",
      path: file,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

function buildTestRecords(files: string[]): string[] {
  return files
    .filter((file) => file.startsWith("tests/") && /\.(test|spec)\.(c|m)?(t|j)sx?$/.test(file))
    .sort();
}

export function buildRepoIndex({ repoRoot }: { repoRoot?: string } = {}): RepoIndex {
  const cwd = repoRoot ? path.resolve(repoRoot) : process.cwd();
  const files = walkRepoFiles(cwd).sort(byCodeUnit);

  const fileMap = {
    generatedAt: new Date().toISOString(),
    repoRoot: cwd,
    counts: {
      totalFiles: files.length,
      agentGuides: files.filter((file) => file.endsWith("/AGENTS.md") || file === "AGENTS.md").length,
      scripts: files.filter((file) => file.startsWith("scripts/")).length,
      // Test files the runner will execute, not every file that happens to sit under tests/.
      tests: buildTestRecords(files).length,
      skills: files.filter(isSkillFile).length,
    },
    categories: categorizeFiles(files),
    taskProfiles: listTaskProfiles(),
    toolHints: TOOL_HINTS,
  };

  const skillsMap = {
    generatedAt: fileMap.generatedAt,
    repoRoot: cwd,
    skills: buildSkillRecords(files),
  };

  const testMap = {
    generatedAt: fileMap.generatedAt,
    repoRoot: cwd,
    tests: buildTestRecords(files),
    // Which tests import each source file, directly or one hop through another module.
    // `test:changed` and `agent:route --path` answer the same question without the index.
    sourceToTests: Object.fromEntries(
      [...sourceToTestsMap({ graph: buildImportGraph({ repoRoot: cwd }) })]
        .sort(([left], [right]) => byCodeUnit(left, right)),
    ),
  };

  return { fileMap, skillsMap, testMap };
}

export function writeRepoIndex({ repoRoot, outDir }: { repoRoot?: string; outDir?: string } = {}): RepoIndexResult {
  const cwd = repoRoot ? path.resolve(repoRoot) : process.cwd();
  const outputDirectory = outDir ? path.resolve(cwd, outDir) : path.join(cwd, ARTIFACTS_AGENT_DIR);
  const index = buildRepoIndex({ repoRoot: cwd });

  fs.mkdirSync(outputDirectory, { recursive: true });

  const paths = {
    fileMap: path.join(outputDirectory, INDEX_FILENAMES.fileMap),
    skillsMap: path.join(outputDirectory, INDEX_FILENAMES.skillsMap),
    testMap: path.join(outputDirectory, INDEX_FILENAMES.testMap),
  };

  fs.writeFileSync(paths.fileMap, `${JSON.stringify(index.fileMap, null, 2)}\n`);
  fs.writeFileSync(paths.skillsMap, `${JSON.stringify(index.skillsMap, null, 2)}\n`);
  fs.writeFileSync(paths.testMap, `${JSON.stringify(index.testMap, null, 2)}\n`);

  return { outputDirectory, paths, index };
}

export function formatRouteReport(route: TaskRoute, { agentGuides = true }: { agentGuides?: boolean } = {}): string {
  const why = route.source === "path-router" ? " (inferred from the files you named)" : route.source === "area-router" ? " (inferred from the area)" : "";
  const lines = [`Task profile: ${route.label} (${route.id})`, `Why: ${route.rationale}${why}`];

  if (route.matchedKeywords?.length) {
    lines.push(`Matched keywords: ${route.matchedKeywords.join(", ")}`);
  }

  if (route.areas.length > 0) {
    lines.push(`Area: ${route.areas.map((area) => area.label).join("; ")}`);
  } else if (route.owningTests.length === 0) {
    lines.push("Area: none of these words name one. Say which page or file, or add `--path <file>` or `--changed`, for first files.");
  }

  const readAnchors = unique(route.docs).slice(0, 5);

  if (readAnchors.length > 0) {
    lines.push("", "Read Anchors:");
    for (const anchor of readAnchors) {
      lines.push(`- ${String(anchor)}`);
    }
  }

  if (route.lessons?.length > 0) {
    lines.push("", `Read Before You Touch (${LESSONS_TABLE.file}):`);
    for (const lesson of route.lessons) {
      lines.push(`- ${String(lesson)}`);
    }
  }

  if (agentGuides && route.agentGuides?.length > 1) {
    lines.push("", "Nested Guides:");
    for (const guide of route.agentGuides.filter((entry) => entry !== ROOT_AGENTS)) {
      lines.push(`- ${guide}`);
    }
  }

  if (route.sections?.length > 0) {
    lines.push("", "Sections:");
    for (const section of route.sections) {
      lines.push(`- ${section.doc} ${section.section} ${section.title}`);
    }
  }

  if (route.skills?.length > 0) {
    lines.push("", "Skills:");
    for (const skill of route.skills) {
      lines.push(`- ${skill} (${SKILLS_PREFIX}${skill}/SKILL.md)`);
    }
  }

  if (route.targets?.length > 0) {
    lines.push("", "Work Targets:");
    for (const target of route.targets) {
      lines.push(`- ${target}`);
    }
  }

  if (route.similarChanges.length > 0) {
    lines.push("", "Similar Past Changes (`git show <commit>` for a worked example):");
    for (const change of route.similarChanges) {
      lines.push(`- ${change.commit} ${change.subject}`, `  ${change.files.join(", ")}`);
    }
  }

  if (route.owningTests?.length > 0) {
    const shown = route.owningTests.slice(0, 12);
    lines.push("", "Owning Tests:");
    for (const test of shown) {
      lines.push(`- ${test}`);
    }
    if (route.owningTests.length > shown.length) {
      lines.push(`- … ${route.owningTests.length - shown.length} more (bun run test:changed)`);
    }
  }

  if (route.tools?.length > 0) {
    lines.push("", "Specialised Tools:");
    for (const tool of route.tools) {
      lines.push(`- ${tool.command} — ${tool.why}`);
    }
  }

  if (route.checks?.length > 0) {
    lines.push("", "Verification Commands:");
    for (const check of route.checks) {
      lines.push(`- ${check}`);
    }
  }

  return lines.join("\n");
}

export function formatDoctorReport(report: DoctorReport): string {
  const lines = [
    `Repo: ${report.repoRoot}`,
    `Branch: ${report.branch}`,
    `Working tree: ${report.clean ? "clean" : `${report.changedFileCount} changed file(s)`}`,
  ];

  if (report.changedFiles.length > 0) {
    lines.push("", "Changed files:");
    for (const entry of report.changedFiles.slice(0, 20)) {
      lines.push(`- ${entry.status} ${entry.file}`);
    }
    if (report.changedFiles.length > 20) {
      lines.push(`- ... ${report.changedFiles.length - 20} more`);
    }
  }

  lines.push("", "Relevant AGENTS.md files:");
  for (const file of report.relevantAgentFiles) {
    lines.push(`- ${file}`);
  }

  lines.push("", formatRouteReport(report.route, { agentGuides: false }));
  return lines.join("\n");
}

export function formatHandoffPacket(result: HandoffResult): string {
  const { packet, route, skill } = result;
  const lines = [`Task profile: ${route.label} (${route.id})`];

  if (skill) {
    lines.push(`Skill: ${skill}`);
  }

  lines.push(
    "",
    "Job",
    `- ${packet.job}`,
    "",
    "Why now",
    `- ${packet.whyNow}`,
    "",
    "Done when",
    `- ${packet.doneWhen}`,
    "",
    "Out of scope",
  );

  for (const item of packet.outOfScope) {
    lines.push(`- ${item}`);
  }

  lines.push("", "Write scope");
  for (const item of packet.writeScope) {
    lines.push(`- ${item}`);
  }

  lines.push("", "Read anchors");
  for (const item of packet.readAnchors) {
    lines.push(`- ${item}`);
  }

  lines.push("", "Constraints");
  for (const item of packet.constraints) {
    lines.push(`- ${item}`);
  }

  lines.push("", "Verification");
  for (const item of packet.verification) {
    lines.push(`- ${item}`);
  }

  lines.push("", "Return contract");
  for (const item of packet.returnContract) {
    lines.push(`- ${item}`);
  }

  return lines.join("\n");
}

export function formatIndexReport(report: RepoIndexResult): string {
  const lines = [
    `Repo index written to: ${report.outputDirectory}`,
    `- file map: ${report.paths.fileMap}`,
    `- skills map: ${report.paths.skillsMap}`,
    `- test map: ${report.paths.testMap}`,
    "",
    "Counts:",
    `- total files: ${report.index.fileMap.counts.totalFiles}`,
    `- agent guides: ${report.index.fileMap.counts.agentGuides}`,
    `- scripts: ${report.index.fileMap.counts.scripts}`,
    `- tests: ${report.index.fileMap.counts.tests}`,
    `- source→test edges: ${Object.keys(report.index.testMap.sourceToTests).length}`,
    `- skills: ${report.index.fileMap.counts.skills}`,
  ];

  return lines.join("\n");
}

