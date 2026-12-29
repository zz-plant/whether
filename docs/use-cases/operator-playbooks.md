# Operator playbooks

How founders, engineering and finance leads, and AI agents can use the weekly guidance, one role at a time.

---

## How it works

Whether reads public market data, turns it into guidance for the week, and gives you something to share. Each decision has three parts, an **Action**, a **Threshold** and a **Reversal Condition**, which you use to pace hiring, spend, and risk.

---

## 1. Monday leadership sync (founder, CEO, chief of staff)

### The problem
Leadership teams often spend 20–30 minutes of their Monday meeting arguing about the market before they agree on the week's priorities.

### What to do
1. **At 8:45 AM Monday**, the Chief of Staff pulls the weekly brief:
   ```bash
   bun run cli:whether -- brief slack
   ```
   *(Or clicks **Copy Brief** from the top fold of [whether.work](https://whether.work))*
2. Pastes the snippet into `#leadership` on Slack.
3. The team starts the agenda from **Room to move**:
   - **Score > 75 (Sunny / Expansion):** Fast-track hiring and expansion decisions.
   - **Score 50–74 (Guarded Expansion / Transitional):** Stage capital commitments; enforce 6-month payback limits.
   - **Score < 50 (Defensive / Scarcity):** Freeze fixed-cost commitments; review all pipeline assumptions.

### Example brief
```markdown
🌤️ WHETHER WEEKLY BRIEF · Week 34 (2026-w34)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Regime: GUARDED EXPANSION (Sunny)
Room to move: 62 / 100
Call: Stage decisions. Avoid irreversible fixed-cost commitments.

OPERATING BOUNDARIES:
• DO NOW (Action): Fund initiatives with <6-month payback. Backfill revenue-critical roles only.
• PAUSE IF (Threshold): BBB credit spreads widen >220 bps or 10Y-2Y yield inversion deepens >15 bps.
• OPEN BACK UP WHEN (Reversal): Funding pressure watch line stays <60 for 2 consecutive refreshes.

PROVENANCE:
US Treasury (2026-08-28) · FRED Rates & Spreads · Confidence: HIGH
Permanent Citable Record: https://whether.work/brief/2026-w34
```

---

## 2. Engineering and tech debt (VP Eng, CTO)

### The problem
An engineering lead asks for 3 months of team time to refactor the database. When interest rates are near zero, work like that is easily approved. When money is tight, a rewrite that takes several quarters to ship can put the company's runway at risk.

### What to do
1. The VP of Engineering checks the **Decision Shield** rules for *Infrastructure / Architecture*:
   ```bash
   bun run cli:whether -- scenario --action rewrite --horizon 6m
   ```
2. They compare the cost of capital with the payback limit.

### Example decision
- **Current Posture:** *Guarded Expansion (Base Rate 5.25%, Curve Flat/Inverted)*
- **Decision Rule:**
  - **Action:** Split the database rewrite into 2-week slices that can each ship alone and cut compute cost right away ($\ge 15\%$).
  - **Threshold / Guardrail:** If the rewrite shows no measurable cost savings within 90 days, stop before phase 2.
  - **Reversal Condition:** Approve long architectural migrations only when the Yield Curve steepens $\ge 50\text{ bps}$ and Fed rate cuts make capital less scarce.

---

## 3. Runway and headcount budgeting (CFO, VP Finance)

### The problem
Finance needs set criteria for when to raise the runway buffer from 12 months to 18–24 months, and when to hold open headcount.

### What to do
1. Finance adds Whether's expanded status to its monthly FP&A review:
   ```bash
   curl -s "https://whether.work/api/cli/status?view=expanded" | jq '.boundedDecision'
   ```
2. Compares the **Cash Availability / Tightness Index** and **BBB Credit Spreads** against internal burn targets.
3. Calibrates the brief to the company's cash position: pick a runway band on `/` (the hero's
   "Calibrate Runway" row, or `?runway=critical|tight|balanced|abundant`, or a month count such
   as `?runway=9`). Below twelve months the weekly call leads with a cash gate and its reversal
   is a cash milestone, not a macro read; above twenty-four it offers a counter-cyclical move at
   the same payback bar. The band is a cookie, never a cash figure, and stays in the browser.
4. For the monthly letter, copies **Investor update** on `/share`: two paragraphs — the regime
   and its move since the prior month-end, then the call and what the runway band means for it —
   with the source stamped underneath.
5. For the board pack, downloads the **Board slide** from `/share` as a native PPTX (editable) or
   a one-page PDF (`/api/export/board-slide?format=pptx|pdf&stage=series-a`).

### Without a finance lead (Founder / CEO)
A founder with no CFO has three numbers, not a runway figure: the bank balance, what goes out each
month, and what comes in.

1. On `/operate/financial`, enter **Cash in the bank**, **Monthly spend** and **Monthly revenue**
   (0 before revenue). Runway is worked out as cash ÷ (spend − revenue) and reaches every surface
   that reads runway. Revenue at or above spend reads as cash-flow positive: the planner says there
   is no runway to plan against rather than asking for one.
2. Read the cards in dates and dollars: the month cash runs out at today's net burn, the month to
   start raising by, the burn adjustment as dollars a month and the runway it buys, and, below the safe
   band, how much more cash or what net burn closes the gap.
3. Set the raise date to fit you: **Months to close a round** and **Months of cash left after** both start at 6, and the
   date moves with them. **If you hire first** shows how much sooner new people would bring it. Under **Your own line for
   hiring**, set the months of runway at which you'd pause hiring.
4. Before a hire or a contract, test it against the same figures. **Check a decision**, on `/` and on
   `/operate`, takes the decision in your own words. Open **Size it against your cash** under the
   answer for the runway after it, with the note this week's guidance carries at that runway.
5. Copy the block or the **Budget memo** (both carry the dated lines and your own lines) into the
   investor update or board pre-read. The planner's link carries the figures and the lines, so a
   co-founder or investor opens the same plan. The figures otherwise stay in the browser.
6. Under **Set your own rules** on `/operate`, leave "Say what a pause or restart means at my runway"
   ticked: the email the day a market line is crossed then says what it means at your runway band.

### Example FP&A rule
- **Rule:** If **BBB Spreads $\ge 2.20\%$** or **Cash Availability Index $\le 45$**, capital markets are pricing significant credit distress.
- **Budget change:**
  1. Increase minimum forward cash buffer from 12 months to 18 months.
  2. Move uncommitted variable marketing spend to high-intent conversion channels.
  3. Require CFO sign-off for any non-revenue headcount additions.

---

## 4. AI agents that sort tickets (AI or DevOps lead)

### The problem
AI agents (such as Cursor, Claude Desktop, or Antigravity) that sort sprint tickets or review PRs don't know what the economy is doing. They may put risky exploratory tickets ahead of fixes that protect revenue.

### What to do
1. Add Whether's **Model Context Protocol (MCP)** server:
   ```json
   {
     "mcpServers": {
       "whether": {
         "url": "https://whether.work/api/mcp"
       }
     }
   }
   ```
2. Before the sprint, the agent calls it:
   ```typescript
   // Agent queries whether status
   const brief = await mcp.callTool("whether", "get_weekly_brief", { cadence: "weekly" });
   
   if (brief.boldnessBudget < 50) {
     // Tag speculative refactors with a hold label
     applyLabel("macro:requires-fast-payback");
   }
   ```

### Example handoff to an agent
```json
{
  "cadence": "weekly",
  "regime": "GUARDED_EXPANSION",
  "boldnessScore": 62,
  "agentHandoff": {
    "prompt": "Evaluate new roadmap proposals with payback constraint: maximum 6 months. Maintain 18+ months forward runway. Do not approve unbounded infrastructure migrations.",
    "payload": {
      "decision_rules": {
        "engineering": "Stage architectural refactors into sub-month milestones.",
        "hiring": "Backfill revenue-generating engineering positions only."
      }
    }
  }
}
```

---

## 5. Board packs and quarterly reviews (founder, board member)

### The problem
In quarterly board meetings, investors and directors may question past hiring or spending decisions with hindsight ("Why did we slow down hiring in Q2?").

### What to do
1. Export the record of past decisions:
   ```bash
   curl -s "https://whether.work/api/decision-memory?clientId=acme-corp&format=csv" > board-macro-audit.csv
   ```
2. Add the permanent links (`https://whether.work/brief/YYYY-wWW`) to the board deck's annex.

### Example citation on a board slide
> *"In Q2 2026, management paced hiring and preserved 21 months of runway in alignment with Whether's published Scarcity posture (Record Date: 2026-05-14, BBB spread 2.45%). This discipline protected cash without requiring dilutive bridge financing."*

---

## Summary

| Who | When | Command, page or endpoint | What you get |
| :--- | :--- | :--- | :--- |
| **Founder / CEO** | Monday Standup | `whether brief slack` | The week's guidance, to paste into Slack |
| **VP Engineering** | Sprint Planning & Debt Review | `whether scenario` / Decision Shield | Tech debt rules with a payback limit |
| **Founder without a finance lead** | Before a hire, a cut or a raise | `/operate/financial` runway planner; "Test it against your runway" on `/` | Runway, cash-out month and raise dates from cash, spend and revenue; budget memo |
| **CFO / VP Finance** | Monthly FP&A Review | `GET /api/cli/status?view=expanded`, `/share` (investor update, board slide) | Guidance for your runway; the investor letter and board slide |
| **AI Agents** | Automated Ticket Triage | MCP (`/api/mcp`) / `GET /api/agent` | Tickets tagged by the week's rules |
| **Board / Directors** | Quarterly Governance | `GET /api/decision-memory` / `/history` | A record of past decisions |
