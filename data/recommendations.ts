/**
 * Insight Database for Regime Station.
 * Translates macro signals into plain-English product and engineering constraints.
 */
export const insightDatabase = {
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
} as const;
