import { stageGuides } from "./stageGuides";
import type { DecisionArea } from "../../lib/report/decisions/boundedDecisionRules";

/*
 * Written for the person in the role, about what they would do differently this
 * week. The first version was the register a reader now recognises as machine
 * copy: "alignment architecture", "narrative infrastructure", "planning
 * entropy", a "Promotion accelerant" block with career ladders drawn in arrows,
 * eight bullets per role that restated one idea eight ways, and a positioning
 * line per role ("Founder/CEO → Lead with clarity."). Each bullet here names a
 * thing the reader can do with a pause line, a restart line or the weekly
 * reading.
 *
 * `hearing` is the other half of the same job (2026-10-31): the pushback,
 * competing takes, rationalizations and questions that come up once a reader
 * takes the published lines into a room, and what the line says back. The
 * prompt is written in the speaker's own voice — an objection ("This role is
 * too important to wait…"), a market take ("Public markets bounced this
 * month…") or a direct question ("Are we pausing everything, or just
 * hiring?") — so the reader is ready for what people actually say, not only for
 * polite questions about the rules. The speaker is a function, never "your
 * CFO". Every reply restates a published line and promises no outcome.
 */
type StakeholderHearing = {
  /** Who is speaking: the function or group, never "your <role>". */
  from: string;
  /** What the group tends to say in the room: pushback, a take or a question. */
  question: string;
  /** What to say back from the published line, in one or two sentences. */
  answer: string;
  /**
   * The area whose line the exchange is about, where it is about one. The
   * homepage shows the exchanges whose area has a crossed pause line this week;
   * one about the whole set of lines (or about a plan, a pack or a quarter)
   * carries none.
   */
  area?: DecisionArea;
};

type StakeholderGuide = {
  slug: string;
  title: string;
  /** Two or three characters for the thread badge; decorative, never the name. */
  avatar: string;
  tagline: string;
  bullets: readonly string[];
  hearing: readonly StakeholderHearing[];
  stageSpecificContent: readonly {
    stageSlug: (typeof stageGuides)[number]["slug"];
    guidance: string;
  }[];
};

export const stakeholderGuides: readonly StakeholderGuide[] = [
  {
    slug: "founders-ceos",
    title: "Founders and CEOs",
    avatar: "CEO",
    tagline: "Decide what to hire, spend and raise this week, and say why in one line.",
    bullets: [
      "Check whether hiring is paused before approving a hire or a large contract.",
      "Time a raise by how hard it is to get money. Ignore the headlines.",
      "Start Monday's leadership meeting with this week's guidance, so everyone is looking at the same numbers.",
      "Send investors the same guidance you are running the company on.",
    ],
    hearing: [
      {
        from: "Hiring manager",
        question: "This role is too important to wait. Leaving it open will cost us the quarter.",
        answer: "While hiring is paused, we're only approving backfills that protect current revenue. We'll open new roles when hiring restarts.",
        area: "hiring",
      },
      {
        from: "Leadership team",
        question: "Competitors are still spending on new bets. If we hold back now, we'll fall behind.",
        answer: "They're spending expensive money. We're keeping new bets small and easy to undo until new bets restart.",
        area: "expansion-bets",
      },
      {
        from: "Team",
        question: "Are we pausing everything, or just hiring?",
        answer: "Each area pauses and restarts separately, so check yours before you change your plan.",
      },
    ],
    stageSpecificContent: [
      {
        stageSlug: "seed",
        guidance:
          "Use it to time the raise and to answer \"why now\". Build the roadmap around your product and customers.",
      },
      {
        stageSlug: "series-a",
        guidance:
          "Set hiring and burn rules for the next six to eight weeks. Write down what would loosen them.",
      },
      {
        stageSlug: "series-b",
        guidance:
          "Agree with your finance lead when each area pauses and restarts, before planning starts.",
      },
      {
        stageSlug: "series-c",
        guidance:
          "Keep the same pause and restart points from quarter to quarter. That gives the board a record to judge updates and large approvals against.",
      },
    ],
  },
  {
    slug: "heads-of-product",
    title: "Heads of product",
    avatar: "Prod",
    tagline: "Pace the roadmap to how much money there is to spend.",
    bullets: [
      "Put short-payback work first while funding pressure is high.",
      "Hold long bets until new bets restart, and tell people which score you're waiting on.",
      "Argue for scope with the same numbers finance is using.",
      "Bring burn down by choosing what to build. Budget cuts aren't the only way.",
    ],
    hearing: [
      {
        from: "Sales",
        question: "We already promised a customer this feature for the quarter. We can't push it back.",
        answer: "We can keep it if the current team can ship it and it pays back soon. If it needs new spending, we'll tell you which score we're waiting on.",
        area: "product-tempo",
      },
      {
        from: "Leadership team",
        question: "We need a big new product bet on the roadmap to show growth for the next round.",
        answer: "Not while new bets are paused. We'll start with what pays back fastest and try new ideas as small trials.",
        area: "expansion-bets",
      },
      {
        from: "Finance",
        question: "Why are we still funding product experiments when spending is on hold?",
        answer: "The long-payback bets are paused. What's left pays back soon and protects revenue we already have.",
        area: "burn-discipline",
      },
    ],
    stageSpecificContent: [
      {
        stageSlug: "seed",
        guidance: "Let your runway decide how ambitious the roadmap is, and your customers decide what's on it.",
      },
      {
        stageSlug: "series-a",
        guidance: "Do the short-payback work first. Leave long bets until conditions improve.",
      },
      {
        stageSlug: "series-b",
        guidance:
          "Bring each area's pause and restart numbers to roadmap reviews, so nobody has to argue about whose project matters most.",
      },
      {
        stageSlug: "series-c",
        guidance: "Write exit criteria into anything that runs several quarters. The board will ask.",
      },
    ],
  },
  {
    slug: "finance-leaders",
    title: "CFOs and finance leads",
    avatar: "CFO",
    tagline: "Turn rates and risk appetite into spending rules other teams can follow.",
    bullets: [
      "Give each area its own pause and restart points. You won't need a blanket freeze.",
      "Tie hiring and spending limits to the weekly numbers, so one bad meeting doesn't change them.",
      "Show the board an outside reference for why the plan is tight or loose.",
      "Agree on one set of weekly numbers anyone can check. Otherwise everyone brings their own take on the economy.",
    ],
    hearing: [
      {
        from: "Investors",
        question: "Public markets bounced this month, so we should go out and raise now.",
        answer: "One good month isn't enough to go early. We'll go out when we're down to the runway we agreed on, or sooner if both scores meet the restart condition for fundraising.",
        area: "capital-raising",
      },
      {
        from: "Budget owners",
        question: "This spend was already in the approved annual plan. Why is it on hold now?",
        answer: "It's still approved, but the timing has changed. If we haven't committed it yet, it waits until spending restarts.",
        area: "burn-discipline",
      },
      {
        from: "Board",
        question: "What number would make us loosen the plan and lean back in?",
        answer: "There's one for each area. When we hit it, that area restarts. We won't restart because of a date or a headline.",
        area: "burn-discipline",
      },
    ],
    stageSpecificContent: [
      {
        stageSlug: "seed",
        guidance: "It's useful for timing a raise. Don't build a model around it.",
      },
      {
        stageSlug: "series-a",
        guidance: "Set hiring and spending limits that keep burn from growing ahead of repeatable revenue.",
      },
      {
        stageSlug: "series-b",
        guidance: "Agree on one baseline with the CEO and the head of product early, while the roadmap can still change.",
      },
      {
        stageSlug: "series-c",
        guidance: "Use the same lines and wording every quarter. The board can compare them.",
      },
    ],
  },
  {
    slug: "strategy-chief-of-staff",
    title: "Strategy and chiefs of staff",
    avatar: "CoS",
    tagline: "Get the leadership team on the same page about the market before planning starts.",
    bullets: [
      "Start planning with this week's guidance and the limits you've already agreed on.",
      "Keep board and investor material consistent with what the company is doing.",
      "Write down what conditions were when you made each decision. Go back to it when that area pauses or restarts.",
      "Spend less time arguing about whose view of the market is right.",
    ],
    hearing: [
      {
        from: "Department leads",
        question: "Our internal numbers look fine. Why let outside interest rates slow our plan?",
        answer: "Our numbers tell us what we can afford today. Interest rates affect how hard the next dollar is to raise.",
        area: "burn-discipline",
      },
      {
        from: "Leadership team",
        question: "We just set quarterly goals three weeks ago. Changing them now will whiplash the team.",
        answer: "We're keeping the goals. We're only slowing down in the areas that paused, and we agreed to that beforehand.",
        area: "expansion-bets",
      },
      {
        from: "Board",
        question: "What changed since the last pack?",
        answer: "I'll give you one line per area, with the score that moved, the date and any pause or restart.",
      },
    ],
    stageSpecificContent: [
      {
        stageSlug: "seed",
        guidance: "Put one line on market conditions in each investor update, and word it the same way each time.",
      },
      {
        stageSlug: "series-a",
        guidance: "Send a short note every six to eight weeks, before people draft quarterly plans.",
      },
      {
        stageSlug: "series-b",
        guidance: "Have every team start its planning from the same weekly guidance.",
      },
      {
        stageSlug: "series-c",
        guidance: "Use the same wording in executive reviews, board prep and investor updates.",
      },
    ],
  },
  {
    slug: "vps-of-engineering",
    title: "Engineering leads",
    avatar: "Eng",
    tagline: "Match hiring and infrastructure spend to what the company can afford.",
    bullets: [
      "When money is tight, put reliability and cost work ahead of delivery speed.",
      "Hold off on infrastructure for scale you haven't reached.",
      "Back up hiring plans with the same numbers finance and product use.",
      "Change the plan when an area pauses or restarts. Until then, leave it alone.",
    ],
    hearing: [
      {
        from: "Product",
        question: "Can we still keep the delivery date even though the new engineering hires are on hold?",
        answer: "Yes, if we cut scope to what the current team can ship well. While hiring is paused, we have to take something off the list.",
        area: "product-tempo",
      },
      {
        from: "Finance",
        question: "Cloud and tooling costs keep creeping up. Why can't we pause reliability work this quarter?",
        answer: "We're pausing infrastructure built ahead of demand. Reliability work stays because it keeps current customers paying.",
        area: "burn-discipline",
      },
      {
        from: "Engineers",
        question: "On-call is stretched thin. When do we open hiring again?",
        answer: "When hiring restarts. Until then we'll ship features more slowly so nobody burns out.",
        area: "hiring",
      },
    ],
    stageSpecificContent: [
      {
        stageSlug: "seed",
        guidance: "Keep the team small and ship. Spend on reliability where customers would notice.",
      },
      {
        stageSlug: "series-a",
        guidance: "Decide how big the team can get, then promise the roadmap and reliability that team can deliver.",
      },
      {
        stageSlug: "series-b",
        guidance:
          "Tie engineering spend to the same pause and restart points as the rest of the company.",
      },
      {
        stageSlug: "series-c",
        guidance: "Use the hiring and spending pauses to set hiring bars and to approve large infrastructure spend.",
      },
    ],
  },
  {
    slug: "boards-investors",
    title: "Boards and investors",
    avatar: "Bd",
    tagline: "See whether management's plan makes sense in this market.",
    bullets: [
      "Judge hiring pace and burn against how hard money is to raise right now.",
      "Ask management which number would change their plan, and check it next quarter.",
      "If management tightens, check that they're following the terms you agreed beforehand.",
      "Back expansion when conditions are good enough for it.",
    ],
    hearing: [
      {
        from: "Other directors",
        question: "Every portfolio company is cutting right now. Should management cut 20% across the board too?",
        answer: "A flat 20% cuts the products that are working too. Look first at which areas are paused and how much runway there is.",
        area: "burn-discipline",
      },
      {
        from: "Management",
        question: "Competitors are pulling back, so this is our chance to spend aggressively and take share.",
        answer: "That works if unit economics are already good enough and runway covers the bet. First check that new bets aren't paused.",
        area: "expansion-bets",
      },
      {
        from: "Co-investors",
        question: "Is the team slowing down because the market tightened or because results slipped?",
        answer: "Look at the pause for the market's part in it, and at the company's own numbers for the rest.",
        area: "capital-raising",
      },
    ],
    stageSpecificContent: [
      {
        stageSlug: "seed",
        guidance: "Don't give it too much weight. At seed, product and customers matter more.",
      },
      {
        stageSlug: "series-a",
        guidance: "Watch whether management keeps to its hiring and burn limits under pressure.",
      },
      {
        stageSlug: "series-b",
        guidance: "Ask for written pause and restart points, and for teams to plan from the same assumptions.",
      },
      {
        stageSlug: "series-c",
        guidance: "Check whether management kept to those points. It's a fair test of how the company is run.",
      },
    ],
  },
] as const;

export const findStakeholderGuide = (slug: string) =>
  stakeholderGuides.find((guide) => guide.slug === slug);
