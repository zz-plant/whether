/**
 * What a pull request may change and still merge itself: how the site looks and reads.
 *
 * An allowlist, so a new folder waits for a person until someone adds it here. Everything that
 * decides what Whether says, records what it said, or controls how a change gets merged is
 * outside it: scoring, data and briefs all live in `lib/` and `data/`, and the few files in the
 * allowed folders that touch them are named below. Anyone can edit an open pull request, but
 * this file is not on its own list, so the rule cannot loosen itself.
 */
const ROUTINE_FOLDERS = ["app/", "content/", "docs/", "packages/ui/", "public/", "tests/"];

/** Inside those folders: the API, the published brief, and scripts that keep running in a reader's browser after an undo. */
const HELD_PATHS = ["app/api/", "app/brief/", "public/sw.js", "public/embed.js"];

/**
 * Words in a path that mean a person reads the change first, wherever the file is. They cover
 * the tests that hold scoring, briefs, the record and this gate in place, and the notes agents
 * read as instructions.
 */
const HELD_WORDS =
  /scor|regime|engine|threshold|calibrat|policy|brief|published|record|archive|snapshot|basis|merge|routine|github|release|deploy|gate|cron|workflow|worker|cloudflare|invariant|check-?tasks|run-?checks|network-?guard|package\.json|agents|claude|\.(?:sh|ya?ml|toml)$/i;

/** The paths a person has to read, of those a pull request touches. None means it may be routine. */
export const pathsNeedingReview = (paths: readonly string[]): string[] =>
  paths.filter(
    (path) =>
      path.split("/").includes("..") ||
      !ROUTINE_FOLDERS.some((folder) => path.startsWith(folder)) ||
      HELD_PATHS.some((held) => path.startsWith(held)) ||
      HELD_WORDS.test(path),
  );
