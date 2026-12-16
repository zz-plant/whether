/**
 * Zero-dependency typed client SDK for Whether (`@whether/sdk`).
 * Wraps the public agent state, MCP tool shim, board exports, and portfolio matrix endpoints.
 */

export type WhetherCadence = "weekly" | "monthly" | "quarterly" | "yearly";
export type WhetherSector = "b2b-saas" | "consumer" | "deeptech-ai";
export type WhetherStage = "seed" | "series-a" | "growth" | "bootstrapped";

export type WhetherFetch = (input: string, init?: RequestInit) => Promise<Response>;

export type WhetherClientOptions = {
  /** Base URL of the Whether deployment (defaults to https://whether.work). */
  baseUrl?: string;
  /** Optional custom fetch implementation (useful in tests or Workers). */
  fetchImpl?: WhetherFetch;
  /** Optional User-Agent or custom headers. */
  headers?: Record<string, string>;
};

export type PortfolioCompany = {
  name: string;
  stage?: WhetherStage;
  sector?: WhetherSector;
  cashUsd?: number;
  monthlySpendUsd?: number;
  monthlyRevenueUsd?: number;
  runwayMonths?: number;
  headcount?: number;
};

export type BoardExportOptions = {
  format?: "pptx" | "pdf";
  stage?: string;
  week?: string;
  whiteLabel?: boolean;
  brand?: string;
};

export type BoardMemoOptions = {
  format?: "md" | "pdf";
  stage?: string;
  runway?: string;
  whiteLabel?: boolean;
  brand?: string;
};

export class WhetherApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: string,
  ) {
    super(message);
    this.name = "WhetherApiError";
  }
}

export class WhetherClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: WhetherFetch;
  private readonly headers: Record<string, string>;

  constructor(options: WhetherClientOptions = {}) {
    this.baseUrl = (options.baseUrl ?? "https://whether.work").replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    this.headers = { Accept: "application/json", ...options.headers };
  }

  private async requestJson(path: string, init?: RequestInit): Promise<unknown> {
    const headers = new Headers(this.headers);
    if (init?.headers) {
      new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    }
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new WhetherApiError(`Whether API ${response.status} on ${path}`, response.status, text);
    }
    return response.json();
  }

  /** Compact (~3KB) current operating state for decision automation. */
  getState(): Promise<unknown> {
    return this.requestJson("/api/agent?view=state");
  }

  /** Full brief for a given cadence (weekly, monthly, quarterly, yearly). */
  getBrief(cadence: WhetherCadence = "weekly"): Promise<unknown> {
    return this.requestJson(`/api/agent?cadence=${encodeURIComponent(cadence)}`);
  }

  /** Invoke any read-only MCP tool through the HTTP GET shim. */
  callTool(
    tool: string,
    params: Record<string, string | number | boolean | undefined> = {},
  ): Promise<unknown> {
    const query = new URLSearchParams({ tool });
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) query.set(key, String(value));
    }
    return this.requestJson(`/api/mcp?${query.toString()}`);
  }

  /** Lint a PRD, RFC, or fixed commitment against today's conditions. */
  lintCommitment(specText: string, cashUsd?: number, monthlySpendUsd?: number): Promise<unknown> {
    return this.callTool("lint_commitment", { specText, cashUsd, monthlySpendUsd });
  }

  /** Get sector-specific benchmarks and bounded rules (b2b-saas, consumer, deeptech-ai). */
  getSectorOverlay(sector: WhetherSector, regime?: string): Promise<unknown> {
    return this.callTool("get_sector_overlay", { sector, regime });
  }

  /** Read SEC EDGAR filings and Item 2.05 restructurings for tracked public companies. */
  getCompanyFilings(company?: string, restructuringsOnly?: boolean): Promise<unknown> {
    return this.callTool("get_company_filings", { company, restructuringsOnly });
  }

  /** Evaluate a multi-company portfolio health matrix against today's conditions. */
  evaluatePortfolio(
    companies: readonly PortfolioCompany[],
    format: "json" | "md" | "csv" = "json",
  ): Promise<unknown> {
    const path = `/api/export/portfolio-matrix?format=${encodeURIComponent(format)}`;
    if (format === "json") {
      return this.requestJson(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companies }),
      });
    }
    return this.fetchImpl(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { ...this.headers, "Content-Type": "application/json" },
      body: JSON.stringify({ companies }),
    }).then(async (response) => {
      if (!response.ok) {
        throw new WhetherApiError(`Whether API ${response.status} on ${path}`, response.status, await response.text().catch(() => ""));
      }
      return response.text();
    });
  }

  /** Download the 1-slide board deck (PPTX or PDF, optionally white-labeled). */
  async downloadBoardSlide(options: BoardExportOptions = {}): Promise<Uint8Array> {
    const query = new URLSearchParams({ format: options.format ?? "pptx" });
    if (options.stage) query.set("stage", options.stage);
    if (options.week) query.set("week", options.week);
    if (options.whiteLabel) query.set("whiteLabel", "1");
    if (options.brand) query.set("brand", options.brand);
    const response = await this.fetchImpl(`${this.baseUrl}/api/export/board-slide?${query.toString()}`);
    if (!response.ok) {
      throw new WhetherApiError(`Board slide export failed (${response.status})`, response.status);
    }
    return new Uint8Array(await response.arrayBuffer());
  }

  /** Download the 2-page Board Pre-Read Memo (Markdown or PDF, optionally white-labeled). */
  async downloadBoardMemo(options: BoardMemoOptions = {}): Promise<Uint8Array | string> {
    const format = options.format ?? "md";
    const query = new URLSearchParams({ format });
    if (options.stage) query.set("stage", options.stage);
    if (options.runway) query.set("runway", options.runway);
    if (options.whiteLabel) query.set("whiteLabel", "1");
    if (options.brand) query.set("brand", options.brand);
    const response = await this.fetchImpl(`${this.baseUrl}/api/export/board-memo?${query.toString()}`);
    if (!response.ok) {
      throw new WhetherApiError(`Board memo export failed (${response.status})`, response.status);
    }
    return format === "pdf" ? new Uint8Array(await response.arrayBuffer()) : response.text();
  }
}

export const createWhetherClient = (options?: WhetherClientOptions): WhetherClient => new WhetherClient(options);
