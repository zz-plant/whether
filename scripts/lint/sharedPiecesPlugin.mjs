/*
 * shared-pieces/use-shared-piece (2026-12-16): flags a hand-written fold,
 * table, clipboard write or share-sheet call outside the shared pieces.
 *
 * - `<details>` -> Fold (@whether/ui/fold, via app/components/ui/fold.tsx),
 *   or UrlDetails when the open state belongs in the link.
 * - `<table>` -> DataTable and its parts (@whether/ui/dataTable).
 * - `navigator.clipboard`, `new ClipboardItem` -> useClipboardCopy /
 *   writeClipboard (app/components/useClipboardCopy.ts).
 * - `navigator.share`, `navigator.canShare` -> shareNatively / canShareNatively
 *   (@whether/ui/nativeShare).
 *
 * The shared pieces themselves (packages/ui/src) and the one fold Fold cannot
 * carry are switched off in .oxlintrc.json. tests/sharedPiecesLint.test.ts runs
 * this rule on a fixture so a change to oxlint's plugin API cannot turn it
 * into a silent no-op.
 */

const MESSAGES = {
  details: "Draw this fold with Fold (app/components/ui/fold.tsx), or UrlDetails when the open state belongs in the link.",
  table: "Draw this table with DataTable and its parts (app/components/ui/dataTable.tsx).",
  clipboard: "Copy through useClipboardCopy or writeClipboard (app/components/useClipboardCopy.ts).",
  share: "Open the share sheet through shareNatively or canShareNatively (app/components/nativeShare.ts).",
};

const isNavigator = (node) =>
  (node.type === "Identifier" && node.name === "navigator") ||
  (node.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === "Identifier" &&
    node.property.name === "navigator");

const propertyName = (node) => {
  if (!node.computed && node.property.type === "Identifier") return node.property.name;
  if (node.computed && node.property.type === "Literal") return String(node.property.value);
  return null;
};

const useSharedPiece = {
  meta: {
    type: "problem",
    docs: { description: "Use the shared fold, table, clipboard and share pieces." },
    messages: MESSAGES,
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier") return;
        if (node.name.name === "details") context.report({ node, messageId: "details" });
        if (node.name.name === "table") context.report({ node, messageId: "table" });
      },
      MemberExpression(node) {
        if (!isNavigator(node.object)) return;
        const name = propertyName(node);
        if (name === "clipboard") context.report({ node, messageId: "clipboard" });
        if (name === "share" || name === "canShare") context.report({ node, messageId: "share" });
      },
      NewExpression(node) {
        if (node.callee.type === "Identifier" && node.callee.name === "ClipboardItem") {
          context.report({ node, messageId: "clipboard" });
        }
      },
    };
  },
};

export default {
  meta: { name: "shared-pieces" },
  rules: { "use-shared-piece": useSharedPiece },
};
