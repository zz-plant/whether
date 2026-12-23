/**
 * Insight Database for Regime Station.
 * Translates macro signals into plain-English product and engineering constraints.
 */
export const insightDatabase = {
  fossilRecord: {
    title: "The Fossil Record",
    subtitle: "What a product's shape says about the money it was built with",
    columns: {
      domain: "Area",
      lowRateArtifact: "Built when money was cheap",
      highRateArtifact: "Built when money was expensive",
      insight: "Why",
    },
    rows: [
      {
        domain: "Infrastructure",
        lowRateArtifact: "Dozens of microservices that need constant coordination",
        highRateArtifact: "One consolidated codebase and fewer moving parts",
        insight:
          "Every extra service needs people to coordinate it. That's easy to pay for when money is cheap and hard when it isn't.",
      },
      {
        domain: "Support",
        lowRateArtifact: "Live chat, phone support and a concierge for customers",
        highRateArtifact: "Self-serve help centers and AI deflection",
        insight:
          "When everyone is growing, support is how you keep users. When money is tight, it gets treated as a cost.",
      },
      {
        domain: "Data",
        lowRateArtifact: "Store everything, keep logs forever",
        highRateArtifact: "Retention policies with hard delete windows",
        insight:
          "Data is worth keeping if you can afford to analyze it. Otherwise it's a storage bill.",
      },
      {
        domain: "Pricing",
        lowRateArtifact: "Free tiers optimized for reach",
        highRateArtifact: "Reverse trials that convert to paid quickly",
        insight:
          "Free users are a marketing cost. When capital is tight, you cut marketing to protect cash flow.",
      },
      {
        domain: "Org chart",
        lowRateArtifact: "Thick middle management layers",
        highRateArtifact: "Player-coaches with wider spans",
        insight:
          "Extra layers of management help keep people when hiring is competitive. When it isn't, output matters more.",
      },
      {
        domain: "Roadmap",
        lowRateArtifact: "Moonshots and bets that keep options open",
        highRateArtifact: "Catching up on the features buyers already expect",
        insight:
          "Long shots are easy to fund when there's plenty of cash. When there isn't, they wait.",
      },
    ],
  },
  regimePlaybooks: {
    title: "Market Climate Playbooks",
    subtitle: "Operational heuristics by climate",
    regimes: [
      {
        key: "SCARCITY",
        tone: "High rates, investors pulling back",
        mandate: "Don't die.",
        insight:
          "Money is scarce and slow to come back. Pick work that pays back within weeks.",
        leadershipPhrases: {
          more: [
            "We need payback in 90 days or less.",
            "Runway comes first. Keep the cash.",
            "If it doesn't earn its keep, pause it.",
          ],
          less: [
            "We'll figure out monetization later.",
            "Scale now, optimize later.",
            "Let's add headcount to get ahead.",
          ],
        },
        stop: [
          "Hiring ahead of revenue",
          "Brand-only marketing",
          "Platform rewrites or migrations",
        ],
        start: [
          "Founder-led sales and customer recovery",
          "Discounts for paying a year up front",
          "Onboarding customers by hand before building new tools",
        ],
        metric: "Cash conversion cycle (how fast $1 spent becomes $1 earned)",
      },
      {
        key: "DEFENSIVE",
        tone: "High rates, investors still selective",
        mandate: "Efficiency first.",
        insight:
          "New customers cost more to win now. Get more from the ones you already have.",
        leadershipPhrases: {
          more: [
            "Protect margin and retention before chasing new customers.",
            "Every hire has to improve our unit economics.",
            "I care more about win rate and expansion than the top line.",
          ],
          less: [
            "Let's open three new markets at once.",
            "Big R&D bets without a near-term customer.",
            "Growth at any price.",
          ],
        },
        stop: [
          "New market expansion",
          "Low-margin tiers",
          "Speculative R&D",
        ],
        start: [
          "Fixing pricing and simplifying your plans",
          "Keeping the customers you have",
          "Using fewer vendors",
        ],
        metric: "Gross margin and net dollar retention",
      },
      {
        key: "VOLATILE",
        tone: "Low rates, investors pulling back",
        mandate: "Safety first.",
        insight:
          "Money is cheap, but buyers are nervous. They'll pay for reliability and pass on experiments.",
        leadershipPhrases: {
          more: [
            "Being reliable matters more than being new right now.",
            "Take risk out of the roadmap and protect the core product.",
            "Make the safe choice easy for buyers.",
          ],
          less: [
            "Let's rebrand right now.",
            "Ship the bold new UI overhaul.",
            "Complex pricing experiments in the funnel.",
          ],
        },
        stop: [
          "Rebrands or identity pivots",
          "Complex pricing experiments",
          "Radical UI changes",
        ],
        start: [
          "Security features and compliance (SOC 2)",
          "Uptime and response-time commitments",
          "Proof you can be trusted at every step of the sale",
        ],
        metric: "Win rate (how often deals die as 'no decision')",
      },
      {
        key: "EXPANSION",
        tone: "Low rates, investors eager",
        mandate: "Land grab.",
        insight:
          "Money is cheap and investors want growth. Moving fast is worth some waste.",
        leadershipPhrases: {
          more: [
            "Take share while money is cheap.",
            "Hire ahead of demand where the pipeline is already there.",
            "Ship it, measure it, and don't wait for perfect data.",
          ],
          less: [
            "Wait for certainty before we hire.",
            "Optimize every cost before we grow.",
            "Hold the roadmap until the data is perfect.",
          ],
        },
        stop: [
          "Over-building before demand shows up",
          "Cost cuts that slow the product down",
          "Hiring so slowly you miss the window",
        ],
        start: [
          "Referrals and easy ways to share",
          "Free tiers or longer trials that are easy to start",
          "Small, fast product bets next to what already works",
          "New regions, one at a time, where demand is clear",
        ],
        metric: "Week-over-week growth and market share",
      },
    ],
  },
  regimeEvidence: {
    title: "Market Climate Evidence",
    subtitle: "Signal-backed rationale with traceable sources",
    regimes: [
      {
        key: "SCARCITY",
        summary:
          "High base rates plus an inverted curve compress access to capital and raise hurdle rates.",
        citations: [
          {
            title: "Daily Treasury Yield Curve Rates",
            source: "US Treasury Fiscal Data",
            url: "https://fiscaldata.treasury.gov/api-documentation/",
            date: "2024-09-30",
            climate: "SCARCITY",
            signal: "Base rate",
            tags: ["treasury", "yield curve", "base rate", "cash tightness"],
            recommendation: {
              label: "Decision shield: hiring approvals",
              href: "/planning#decision-shield",
            },
          },
          {
            title: "10-Year vs. 2-Year Treasury Spread",
            source: "FRED",
            url: "https://fred.stlouisfed.org/series/T10Y2Y",
            date: "2024-09-30",
            climate: "SCARCITY",
            signal: "Curve slope",
            tags: ["curve inversion", "risk appetite", "recession risk"],
            recommendation: {
              label: "Leadership summary: tighten roadmap bets",
              href: "/#executive-snapshot",
            },
          },
        ],
      },
      {
        key: "DEFENSIVE",
        summary:
          "Rates remain elevated, but the curve stabilizes—capital exists, yet demands efficiency.",
        citations: [
          {
            title: "Daily Treasury Yield Curve Rates",
            source: "US Treasury Fiscal Data",
            url: "https://fiscaldata.treasury.gov/api-documentation/",
            date: "2024-09-23",
            climate: "DEFENSIVE",
            signal: "Base rate",
            tags: ["treasury", "base rate", "cost of capital"],
            recommendation: {
              label: "Decision shield: pricing posture",
              href: "/planning#decision-shield",
            },
          },
          {
            title: "Treasury Yield Curve Methodology",
            source: "US Treasury",
            url: "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView",
            date: "2024-09-23",
            climate: "DEFENSIVE",
            signal: "Curve slope",
            tags: ["yield curve", "methodology", "risk appetite"],
            recommendation: {
              label: "Playbook: efficiency guardrails",
              href: "/planning#playbook",
            },
          },
        ],
      },
      {
        key: "VOLATILE",
        summary:
          "Rates ease, but the curve stays flat or inverted, signaling risk-off behavior despite liquidity.",
        citations: [
          {
            title: "10-Year vs. 2-Year Treasury Spread",
            source: "FRED",
            url: "https://fred.stlouisfed.org/series/T10Y2Y",
            date: "2024-09-16",
            climate: "VOLATILE",
            signal: "Curve slope",
            tags: ["curve slope", "risk appetite", "buyer caution"],
            recommendation: {
              label: "Decision shield: roadmap bets",
              href: "/planning#decision-shield",
            },
          },
          {
            title: "Daily Treasury Yield Curve Rates",
            source: "US Treasury Fiscal Data",
            url: "https://fiscaldata.treasury.gov/api-documentation/",
            date: "2024-09-16",
            climate: "VOLATILE",
            signal: "Base rate",
            tags: ["treasury", "base rate", "liquidity"],
            recommendation: {
              label: "Weekly action summary",
              href: "/#weekly-action-summary",
            },
          },
        ],
      },
      {
        key: "EXPANSION",
        summary:
          "Lower base rates with a positive curve signal risk-on funding conditions and faster cycles.",
        citations: [
          {
            title: "Daily Treasury Yield Curve Rates",
            source: "US Treasury Fiscal Data",
            url: "https://fiscaldata.treasury.gov/api-documentation/",
            date: "2024-09-09",
            climate: "EXPANSION",
            signal: "Base rate",
            tags: ["treasury", "base rate", "expansion"],
            recommendation: {
              label: "Playbook: growth stance",
              href: "/planning#playbook",
            },
          },
          {
            title: "10-Year vs. 2-Year Treasury Spread",
            source: "FRED",
            url: "https://fred.stlouisfed.org/series/T10Y2Y",
            date: "2024-09-09",
            climate: "EXPANSION",
            signal: "Curve slope",
            tags: ["curve slope", "risk on", "funding"],
            recommendation: {
              label: "Decision shield: growth bets",
              href: "/planning#decision-shield",
            },
          },
        ],
      },
    ],
  },
  decisionShield: {
    title: "Decision Shield",
    subtitle: "Decision guidance by market condition",
    columns: {
      requestType: "Request type",
      tight: "In constrained markets",
      loose: "In growth markets",
    },
    rows: [
      {
        requestType: "Can we hire?",
        tight:
          "No, unless the role pays for itself within 90 days through direct revenue.",
        loose: "Yes. Hire ahead of the curve to capture capacity.",
      },
      {
        requestType: "Can we rewrite?",
        tight: "No. Prioritize maintenance and reliability work only.",
        loose:
          "Yes, if it materially improves delivery speed for the next two years.",
      },
      {
        requestType: "Can we launch X?",
        tight:
          "Maybe, only if it reduces churn or meaningfully upsells current users.",
        loose: "Yes. Test quickly and use results to guide the next investment.",
      },
      {
        requestType: "Can we discount?",
        tight: "Yes, but only in exchange for annual upfront cash.",
        loose: "No. Optimize for user count and adoption, not cash collection.",
      },
    ],
  },
  // `/operate`'s Finance strategy step: the runway target is the step's line,
  // the rest its body (app/components/appendix/financeStrategyPanel.tsx).
  financeStrategyMode: {
    regimes: [
      {
        key: "SCARCITY",
        runwayPosture: "Aim for 24+ months of runway, and freeze spending you don't need.",
        hiringThrottle: "Hire for roles that pay back in under 90 days or keep key customers. Skip the rest.",
        budgetFocus: ["Getting paid faster", "Fewer vendors", "Extending runway"],
        watchSignals: [
          "Long-term rates falling further below short-term",
          "Short-term rates staying above neutral",
          "Credit spreads widening",
        ],
      },
      {
        key: "DEFENSIVE",
        runwayPosture: "Keep 18–24 months of runway, and keep side bets small.",
        hiringThrottle: "Add people where existing customers will clearly pay for it, and nowhere else.",
        budgetFocus: ["Gross margin", "Keeping customers", "Pricing cleanup"],
        watchSignals: ["Long vs. short rates settling down", "Short-term rates levelling off", "Inflation cooling"],
      },
      {
        key: "VOLATILE",
        runwayPosture: "Keep 18 months of runway, with cash set aside.",
        hiringThrottle: "Hire for reliability and customer trust before growth.",
        budgetFocus: ["Risk controls", "Security and compliance", "Reliability"],
        watchSignals: ["Low risk appetite", "Long- and short-term rates close together", "Buyers hesitating"],
      },
      {
        key: "EXPANSION",
        runwayPosture: "12–18 months of runway is fine, as long as you've agreed limits on growth.",
        hiringThrottle: "Hire ahead of demand in sales and product.",
        budgetFocus: ["Winning market share", "Sales capacity", "New product bets"],
        watchSignals: ["Long-term rates rising further above short-term", "Short-term rates falling", "Investors eager to fund"],
      },
    ],
  },
  strategyBriefing: {
    title: "Strategy Brief Generator",
    subtitle: "Macro-only executive narrative ready for leadership updates",
    regimes: [
      {
        key: "SCARCITY",
        headline: "Survival posture: protect cash and shorten payback windows.",
        narrative:
          "Capital is expensive and risk appetite is muted. Default to reversible moves and immediate cash conversion.",
        priorities: ["Protect runway", "Monetize existing demand", "Cut optionality bets"],
        watchlist: ["Cash conversion cycle", "Down-round signals", "Churn spike risk"],
        reversalTriggers: ["Curve re-steepens", "Base rates fall below tightness band"],
      },
      {
        key: "DEFENSIVE",
        headline: "Efficiency posture: defend margins and deepen customer value.",
        narrative:
          "Funding is available but selective. This is a margin-defense environment where efficiency wins.",
        priorities: ["Retention programs", "Packaging improvements", "Operational leverage"],
        watchlist: ["Net dollar retention", "Gross margin drift", "Cycle time creep"],
        reversalTriggers: ["Sustained curve steepening", "Risk appetite climbs"],
      },
      {
        key: "VOLATILE",
        headline: "Safety posture: prioritize trust, reliability, and proof.",
        narrative:
          "Liquidity exists but confidence is shaky. Buyers demand safety signals and reliable delivery.",
        priorities: ["Trust & compliance", "Uptime and response-time commitments", "Customer risk reduction"],
        watchlist: ["Pipeline stalls", "Security incidents", "Procurement delays"],
        reversalTriggers: ["Risk appetite rebound", "Bravery signal crosses threshold"],
      },
      {
        key: "EXPANSION",
        headline: "Growth posture: move fast, capture share, and accept controlled waste.",
        narrative:
          "Risk appetite is elevated. The opportunity cost of moving slowly is higher than modest inefficiency.",
        priorities: ["Speed to market", "Distribution loops", "New product wedges"],
        watchlist: ["Demand spike", "Capacity strain", "Competitive blitz moves"],
        reversalTriggers: ["Curve flattens", "Base rates trend upward"],
      },
    ],
  },
  decisionShieldTemplates: {
    title: "Decision Shield Templates",
    subtitle: "Default public-data stances by regime",
    decisions: [
      {
        title: "Hiring",
        stances: {
          SCARCITY: "Freeze unless role pays for itself in <90 days.",
          DEFENSIVE: "Approve only high-ROI, margin-supporting roles.",
          VOLATILE: "Bias toward trust, reliability, and customer safety roles.",
          EXPANSION: "Hire ahead of demand in growth and revenue capacity.",
        },
      },
      {
        title: "Pricing",
        stances: {
          SCARCITY: "Trade discounts for upfront cash and shorter payback.",
          DEFENSIVE: "Optimize packaging before discounting.",
          VOLATILE: "Keep pricing simple; avoid complex experiments.",
          EXPANSION: "Prioritize adoption; use generous trials.",
        },
      },
      {
        title: "Roadmap",
        stances: {
          SCARCITY: "Ship monetization and retention only.",
          DEFENSIVE: "Prioritize margin and churn reduction.",
          VOLATILE: "Lead with reliability and trust signals.",
          EXPANSION: "Accelerate distribution and new product bets.",
        },
      },
    ],
  },
  metaInsight: {
    title: "Meta-Insight",
    statement: "Strategy is not a personality trait. It is an adaptation.",
    description:
      "Leaders fail when they cling to a fixed identity (\"visionary\" or \"operator\") instead of changing posture as the external physics change.",
    bullets: [
      "Lag is the enemy.",
      "Physics is the boss.",
      "Survival is the prerequisite for morality.",
    ],
  },
} as const;
