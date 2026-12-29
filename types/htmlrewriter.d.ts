/**
 * Bun's built-in HTMLRewriter (the Cloudflare streaming-HTML API), declared as far as
 * `lib/runtime/pageMarkdown.ts`, `scripts/advice-corpus/htmlText.ts` and `tests/fixtures/htmlQuery.ts` use it. The repo
 * carries no Bun or Workers type package.
 */
export {};

declare global {
  interface HTMLRewriterTextChunk {
    readonly text: string;
  }

  interface HTMLRewriterComment {
    readonly text: string;
  }

  interface HTMLRewriterElement {
    readonly tagName: string;
    readonly attributes: Iterable<[name: string, value: string]>;
    getAttribute(name: string): string | null;
    hasAttribute(name: string): boolean;
    before(content: string, options?: { html?: boolean }): void;
    after(content: string, options?: { html?: boolean }): void;
    onEndTag(handler: () => void): void;
  }

  interface HTMLRewriterHandlers {
    element?(element: HTMLRewriterElement): void;
    text?(chunk: HTMLRewriterTextChunk): void;
    comments?(comment: HTMLRewriterComment): void;
  }

  class HTMLRewriter {
    on(selector: string, handlers: HTMLRewriterHandlers): HTMLRewriter;
    transform(input: string): string;
    transform(input: Response): Response;
  }
}
