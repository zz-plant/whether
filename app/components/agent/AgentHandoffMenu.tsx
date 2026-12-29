import { siteUrl } from "../../../lib/siteUrl";
import { CopyTextButton } from "../copyTextButton";
import { ActionLink } from "../ui/actionLink";
import { Fold } from "../ui/fold";

const MCP_CONFIG = JSON.stringify({ mcpServers: { whether: { url: `${siteUrl}/api/mcp` } } }, null, 2);

/**
 * "Use in an assistant": hand the current page or answer to a reader's own model,
 * copy the MCP config, or open the API docs. A native disclosure, so it works
 * without a client island of its own.
 */
export function AgentHandoffMenu({
  prompt,
  label = "Use in an assistant",
  className = "",
}: {
  prompt: string;
  label?: string;
  className?: string;
}) {
  const encoded = encodeURIComponent(prompt);
  const links = [
    { name: "Claude", href: `https://claude.ai/new?q=${encoded}` },
    { name: "ChatGPT", href: `https://chatgpt.com/?q=${encoded}` },
    { name: "Perplexity", href: `https://www.perplexity.ai/search?q=${encoded}` },
  ];
  return (
    <Fold
      chevron="none"
      className={`relative inline-block ${className}`.trim()}
      summary={label}
      summaryClassName="weather-button weather-focus-ring inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-fluid-sm font-semibold"
    >
      <div className="absolute left-0 top-full z-[var(--z-menu)] mt-2 w-72 max-w-[min(18rem,calc(100vw-2rem))] rounded-lg border border-[color:var(--border-default)] bg-[var(--bg-raised)] p-3 shadow-xl sm:left-auto sm:right-0">
        <p className="text-fluid-nano font-mono uppercase tracking-wider text-slate-400">Ask your own model</p>
        <ul className="mt-2 space-y-1">
          {links.map((link) => (
            <li key={link.name}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="weather-focus-ring block rounded-md px-2 py-2 text-fluid-sm font-semibold text-[var(--accent-action)] underline underline-offset-4 hover:bg-[var(--bg-nested-light)]"
              >
                {link.name}
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-3 border-t border-[color:var(--border-subtle)] pt-3">
          <CopyTextButton label="Copy MCP config" text={MCP_CONFIG} targetId="agent-mcp-config" activationCommitment={null} compact />
          <p className="mt-2 text-fluid-nano text-slate-400">
            <ActionLink href="/api-docs#mcp" variant="inline">API and MCP docs</ActionLink>
          </p>
        </div>
      </div>
    </Fold>
  );
}
