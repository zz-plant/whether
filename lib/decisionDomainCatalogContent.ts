export const postureKeys = ["risk-on", "safety-mode", "transition"] as const;

export const startSituations = ["Hiring", "Pricing", "Roadmap", "PMF", "Launch", "Governance"] as const;

export const toolkitSlugs = [
  "pmf",
  "focus",
  "rollback",
  "decision-rights",
  "claims",
  "launch-gates",
  "ops-capacity",
] as const;

export const situationUseCaseSlugs = [
  "measure-pmf",
  "avoid-premature-scaling",
  "roadmap-focus",
  "pricing-change",
  "launch-gates",
  "decision-rights",
  "ops-capacity",
  "ai-claims",
] as const;

export const failureModes = [
  "regime-mismatch",
  "premature-scaling",
  "irreversibility",
  "proxy-lock-in",
  "feedback-latency",
  "portfolio-thrash",
  "governance-theater",
  "fragility-under-stress",
  "complexity-debt",
  "risk-externalization",
] as const;

export const rawDecisionDomainCatalog = {
  postureDefinitions: [
    {
      slug: "risk-on",
      title: "Speed up",
      summary: "For when demand is rising and you can undo a decision quickly.",
      trigger: "The readings are strong enough to run more experiments and expand where results already show.",
      defaults: [
        "Run more experiments on the bets with the biggest upside.",
        "Fund several roadmap options, and write down when you'd stop each one.",
        "Put work with a short payback and proven demand first.",
      ],
    },
    {
      slug: "safety-mode",
      title: "Slow down",
      summary: "For when the downside is large and a mistake is expensive.",
      trigger: "The readings show tighter funding, or demand that may not hold.",
      defaults: [
        "Protect retention, reliability, and cash runway.",
        "Hold hiring and any other commitment that takes more than a quarter to unwind.",
        "Pick work you can undo that shows results within weeks.",
      ],
    },
    {
      slug: "transition",
      title: "Hold",
      summary: "For when things are changing but the readings disagree.",
      trigger: "The readings are moving, but the move hasn't lasted a second week.",
      defaults: [
        "Get options ready, and write down what would start each one.",
        "Plan for the upside and the downside at the same time.",
        "Delay any scaling you can't undo until the reading holds.",
      ],
    },
  ],
  startSituations,
  useCaseRoles: [
    {
      slug: "ceo",
      title: "CEO",
      decisions: ["Where to place the next dollar", "How fast to hire", "What to sequence first"],
      failureModes: ["Premature scaling", "Portfolio thrash"],
      postureShifts: ["Slow down when paybacks stretch past 12 months", "Speed up again when demand has held for two quarters"],
      recommendedToolkitSlugs: ["pmf", "focus", "rollback"],
    },
    {
      slug: "board",
      title: "Board",
      decisions: ["How much risk to take", "How often to review", "When to release the next investment"],
      failureModes: ["Governance theater", "Risk externalization"],
      postureShifts: ["Meet more often when funding is tight", "Delegate more once conditions ease"],
      recommendedToolkitSlugs: ["decision-rights", "launch-gates"],
    },
    {
      slug: "product",
      title: "Product",
      decisions: ["What gets on the roadmap", "How much discovery to fund", "When to adjust pricing"],
      failureModes: ["Proxy lock-in", "Feedback latency"],
      postureShifts: ["Ask for proof before funding discovery when money is tight", "Fund several options at once when it isn't"],
      recommendedToolkitSlugs: ["focus", "pmf", "claims"],
    },
    {
      slug: "engineering",
      title: "Engineering",
      decisions: ["Where capacity goes", "How much to spend on reliability", "Which architecture commitments to make"],
      failureModes: ["Complexity debt", "Fragility under stress"],
      postureShifts: ["Leave the reliability budget alone in a slowdown", "Save platform bets for better conditions"],
      recommendedToolkitSlugs: ["ops-capacity", "rollback", "launch-gates"],
    },
    {
      slug: "growth-gtm",
      title: "Growth and sales",
      decisions: ["Which channels to fund", "How fast to run campaigns", "Which claims to make in public"],
      failureModes: ["AI claims overreach", "Premature scaling"],
      postureShifts: ["Stick to channels with a proven cost per customer when it's time to slow down", "Add acquisition spend when conditions improve"],
      recommendedToolkitSlugs: ["claims", "pmf", "launch-gates"],
    },
    {
      slug: "ops-risk",
      title: "Ops & risk",
      decisions: ["Who decides what", "How much compliance to take on", "Whether the team can take a shock"],
      failureModes: ["Governance theater", "Risk externalization"],
      postureShifts: ["Add checkpoints while the readings disagree", "Remove the extra controls once the readings have held for a month"],
      recommendedToolkitSlugs: ["decision-rights", "ops-capacity"],
    },
  ],
  situationUseCaseDefinitions: [
    { slug: "measure-pmf", title: "Measure PMF", recommendedToolkitSlugs: ["pmf", "focus"] },
    {
      slug: "avoid-premature-scaling",
      title: "Avoid premature scaling",
      recommendedToolkitSlugs: ["rollback", "launch-gates"],
    },
    { slug: "roadmap-focus", title: "Roadmap focus", recommendedToolkitSlugs: ["focus", "ops-capacity"] },
    { slug: "pricing-change", title: "Pricing change", recommendedToolkitSlugs: ["claims", "rollback"] },
    { slug: "launch-gates", title: "Launch gates", recommendedToolkitSlugs: ["launch-gates", "rollback"] },
    {
      slug: "decision-rights",
      title: "Decision rights",
      recommendedToolkitSlugs: ["decision-rights", "ops-capacity"],
    },
    { slug: "ops-capacity", title: "Ops capacity", recommendedToolkitSlugs: ["ops-capacity", "decision-rights"] },
    { slug: "ai-claims", title: "AI claims", recommendedToolkitSlugs: ["claims", "launch-gates"] },
  ],
  situationRouting: {
    Hiring: "avoid-premature-scaling",
    Pricing: "pricing-change",
    Roadmap: "roadmap-focus",
    PMF: "measure-pmf",
    Launch: "launch-gates",
    Governance: "decision-rights",
  },
  toolkitDefinitions: [
    {
      slug: "pmf",
      title: "PMF toolkit",
      whenToUse: "For when you want proof of demand before adding cost.",
      byPosture: "Prove retention first if conditions say slow down. If they say speed up, push for growth you can repeat.",
      operatingOutcome: "A go or hold decision based on retention.",
      decisionThisSession: "Pick one: invest, hold, or narrow to one segment.",
      tightenNow: "Cut acquisition spend until retention is proven in each segment.",
      loosenNow: "Add channel spend for segments with repeat usage.",
      proceedThreshold: "Proceed when retention on the core action clears your agreed bar for two cohorts in a row.",
      stopTrigger: "Stop incremental acquisition spend when repeat usage drops below the agreed floor.",
      reversalTrigger: "Go back to hold if two cohorts in a row lose retention quality.",
      decisionArtifact: "A 30-day PMF action memo with the decision, the pause line and a next review date.",
      timeToRun: "60-90 minutes with Product + Growth + Finance.",
      recommendedParticipants: "Product lead, Growth lead, Finance partner, and the team owning activation/retention.",
      prepChecklist: [
        "Bring the latest 2-3 cohorts with activation and retention broken out by segment.",
        "Pull the paid vs organic acquisition split to see how much demand you're buying.",
        "Collect 5 recent churn and 5 retained-user interviews for qualitative context.",
      ],
      successSignals: [
        "You leave with one PMF decision (invest, hold, or narrow) and a date to look again.",
        "At least one low-quality segment drops down the list.",
        "Next cycle's budget depends on a retention number.",
      ],
      instruments: ["PMF evidence checklist", "Cohort quality rubric", "Retention interview template"],
      runSequence: [
        {
          phase: "Collect",
          objective: "Look at what the last 2-3 cohorts did.",
          prompts: [
            "What share of users keep coming back to do the main thing the product is for?",
            "Which cohorts got better on their own, and which only because we stepped in?",
          ],
          deliverable: "One-page PMF evidence sheet with cohort trend highlights.",
        },
        {
          phase: "Stress-test",
          objective: "Find out how much of the demand comes from channel spend or novelty.",
          prompts: [
            "If we stopped paying for acquisition this week, how many active users would we still have?",
            "Which customers keep coming back without us holding their hand?",
          ],
          deliverable: "Cohort quality score with confidence notes and known blind spots.",
        },
        {
          phase: "Translate",
          objective: "Turn what you found into an invest, hold or narrow decision.",
          prompts: [
            "What number would we need to see to go from holding to scaling?",
            "What do we stop funding until we see it?",
          ],
          deliverable: "30-day PMF action memo: invest, hold, or narrow segment.",
        },
      ],
      misuseCases: ["Treating top-line growth as PMF", "Scaling channels before cohort quality is stable"],
    },
    {
      slug: "focus",
      title: "Roadmap focus toolkit",
      whenToUse: "For when priorities are unclear.",
      byPosture: "A slowdown is the time to narrow the scope. You can reopen adjacent options when conditions improve, with a stop rule on each.",
      operatingOutcome: "A roadmap that fits the team you have, with the trade-offs and the paused work written down.",
      decisionThisSession: "Decide what to keep, pause, and speed up this cycle.",
      tightenNow:
        "Ship the roadmap items that show customer value within six weeks and pause the rest.",
      loosenNow:
        "Relax constraints on bets with impact inside 90 days and a named owner checking in.",
      proceedThreshold: "Proceed when team load, critical dependencies and review dates are within plan.",
      stopTrigger:
        "Stop adding scope when any team passes its agreed work-in-progress limit or funding pressure crosses the pause line.",
      reversalTrigger:
        "Reopen paused work after two improving weekly briefs or one month with funding pressure below the pause line.",
      decisionArtifact: "A published focus memo with a not-doing list and escalation owners.",
      timeToRun: "45-75 minutes with Product + Engineering + Design.",
      recommendedParticipants: "Product manager, engineering manager, design lead, and one operations/program partner.",
      prepChecklist: [
        "List all in-flight initiatives with owner, stage, and expected customer impact.",
        "Bring current team capacity assumptions (headcount, PTO, support/on-call load).",
        "Find any dates that can't move without affecting someone outside the company.",
      ],
      successSignals: [
        'The quarter has a published "not doing" list that teams can reference.',
        "Fewer critical dependencies, and an escalation owner for each one left.",
        "Each team has a work-in-progress limit, reviewed weekly.",
      ],
      instruments: ["Keep/pause/accelerate board", "Dependency heatmap", "Focus memo template"],
      runSequence: [
        {
          phase: "Map",
          objective: "List what's in flight and the dependencies nobody has written down.",
          prompts: [
            "Which projects tie up the people everything else is waiting on?",
            "Where would one team running late hold up several things at once?",
          ],
          deliverable: "Dependency heatmap across current quarter initiatives.",
        },
        {
          phase: "Prioritize",
          objective: "Choose what to keep, pause, or speed up under this week's guidance.",
          prompts: [
            "What matters most in the next three months?",
            "What could we pause that customers would barely notice and we wouldn't regret?",
          ],
          deliverable: "Keep/Pause/Accelerate board with named owners.",
        },
        {
          phase: "Commit",
          objective: "Lock the scope and say what won't happen this cycle.",
          prompts: [
            "What are we saying no to this quarter, out loud?",
            "What would have to happen for us to pick paused work back up?",
          ],
          deliverable: "Focus memo shared with leadership and execution teams.",
        },
      ],
      misuseCases: ["Adding projects without saying what gives"],
    },
    {
      slug: "rollback",
      title: "Commitment & rollback toolkit",
      whenToUse: "For hiring, pricing, or architecture moves that are hard to undo.",
      byPosture: "Set the rollback conditions earlier than usual when funding is tight. In better conditions, let an experiment try more.",
      operatingOutcome: "A decision note that says when you'd roll back, written before any money you can't recover is spent.",
      decisionThisSession: "Approve or reject the commitment, and name who can roll it back.",
      tightenNow: "Shorten the rollback window and set the rollback conditions earlier.",
      loosenNow: "Widen the experiment's scope, with one named person still able to roll it back.",
      proceedThreshold: "Proceed when the unwind cost, the owner and the rollback conditions are all written down.",
      stopTrigger: "Stop expanding the commitment when a leading indicator crosses a line in the register.",
      reversalTrigger: "Roll back as soon as the owner says so.",
      decisionArtifact: "A signed commitment note with the rollback register and the messages ready to send.",
      timeToRun: "45-60 minutes per major commitment.",
      recommendedParticipants: "Decision owner, finance owner, delivery owner, and communications counterpart.",
      prepChecklist: [
        "Work out the sunk cost at day 7, day 30 and day 90.",
        "Choose the dashboard you'll use to decide a rollback.",
        "Draft customer and internal rollback messaging before the decision is approved.",
      ],
      successSignals: [
        "The rollback line and owner are written into the launch/commitment note.",
        "A dry-run confirms teams can unwind within the stated window.",
        "A review date is set before resources are committed.",
      ],
      instruments: ["Reversibility test", "Rollback register", "Pre-mortem checklist"],
      runSequence: [
        {
          phase: "Classify",
          objective: "Decide whether the commitment is reversible, partially reversible or locked in.",
          prompts: [
            "If we had to undo this within a month, what's the quickest way?",
            "Which costs can't we get back once this launches?",
          ],
          deliverable: "Reversibility classification with unwind cost estimate.",
        },
        {
          phase: "Pre-wire",
          objective: "Pick the signs that would start a rollback.",
          prompts: [
            "What two early signs would tell us this isn't working?",
            "Who can call a rollback on the spot?",
          ],
          deliverable: "Rollback register with the lines and owners.",
        },
        {
          phase: "Rehearse",
          objective: "Check that the team can roll back without confusion.",
          prompts: [
            "If we roll back, what do we do in the first 24 hours, and in what order?",
            "Which customers, teams or vendors need to hear first?",
          ],
          deliverable: "Pre-mortem and rollback communication plan.",
        },
      ],
      misuseCases: ["Making a bet you can't undo with no fallback"],
    },
    {
      slug: "decision-rights",
      title: "Decision rights toolkit",
      whenToUse: "For when unclear ownership is slowing decisions.",
      byPosture: "Escalate more in a slowdown and delegate more when conditions improve.",
      operatingOutcome: "A named owner for each critical decision, a path for escalating it, and a review slot each week.",
      decisionThisSession: "Give each critical decision one owner and one person to escalate to.",
      tightenNow:
        "Add an approval check to every risky decision, and escalate it earlier.",
      loosenNow: "Delegate more authority and close decisions faster.",
      proceedThreshold: "Proceed when every critical decision has one owner, a named reviewer, and a response time.",
      stopTrigger:
        "Stop deciding by consensus in meetings when no owner is named or the decision could change next week.",
      reversalTrigger:
        "Return to tighter approvals if delegated decisions exceed their risk limits or a score nears a change in conditions.",
      decisionArtifact: "Decision rights matrix with an escalation ladder and a weekly review slot.",
      timeToRun: "60 minutes to map rights, plus 15-minute weekly operating review.",
      recommendedParticipants:
        "Exec sponsor, function leads, and program/planning owner who tracks decision cycle time.",
      prepChecklist: [
        "Gather 5-10 recent decisions that slipped, escalated late, or bounced between teams.",
        "Write down who approves things today, even unofficially, to see where decisions wait.",
        "Agree where decision rights will be written down after the session.",
      ],
      successSignals: [
        "Every critical decision has one owner and a known escalation path.",
        "Decisions close faster within the next two operating reviews.",
        "Escalations happen on the conditions you agreed.",
      ],
      instruments: ["Decision rights matrix", "Escalation ladder", "Weekly review checklist"],
      runSequence: [
        {
          phase: "Inventory",
          objective: "List recurring decisions that get delayed because nobody is sure who owns them.",
          prompts: [
            "Which decisions keep getting stuck in meetings between teams?",
            "Where are we waiting for everyone to agree, with nobody owning the decision?",
          ],
          deliverable: "Top decision inventory with cycle-time pain points.",
        },
        {
          phase: "Assign",
          objective: "Name the owner, who must contribute, and when it goes up the chain.",
          prompts: [
            "Whose decision is this, and who has to weigh in versus who'd just be good to hear from?",
            "How risky does this have to get before it goes up the chain, and to whom?",
          ],
          deliverable: "Decision rights matrix and escalation ladder.",
        },
        {
          phase: "Operate",
          objective: "Keep the weekly review going so decisions don't slide back to whoever is in the room.",
          prompts: [
            "What do we check each week to make sure decisions get done and looked at again?",
            "How would we notice decisions slipping back into meetings where no one owns them?",
          ],
          deliverable: "Weekly review checklist added to the leadership routine.",
        },
      ],
      misuseCases: ["Confusing consensus with accountability"],
    },
    {
      slug: "launch-gates",
      title: "Launch gates toolkit",
      whenToUse: "For a launch that needs a go or no-go bar set in advance.",
      byPosture: "Raise the quality bar in a slowdown. When conditions improve, launch sooner and learn from it.",
      operatingOutcome: "A launch decision made against numbers set in advance, with one person named to roll it back.",
      decisionThisSession: "Decide go or no-go, and name who owns the rollback and each deferred risk.",
      tightenNow: "Make reliability and support readiness hard blockers.",
      loosenNow: "Relax a non-critical gate if the launch would teach you something you can't learn another way.",
      proceedThreshold: "Proceed when every scorecard gate passes and each remaining risk has a named mitigation.",
      stopTrigger: "Stop the launch when any hard blocker falls below its pass mark.",
      reversalTrigger: "Send the rollback messages when early launch signals cross their limits.",
      decisionArtifact: "Signed go/no-go note linked to gate scorecard and rollback owner.",
      timeToRun: "30-45 minutes per launch gate review.",
      recommendedParticipants:
        "Release owner, engineering lead, product lead, support lead, and incident commander/backstop.",
      prepChecklist: [
        "Pre-fill the gate scorecard with current values 24 hours before review.",
        "List unresolved launch risks with severity and mitigation owner.",
        "Prepare rollback communication drafts for customer-facing and internal channels.",
      ],
      successSignals: [
        "Go/no-go is recorded in the same meeting, with the reason and the owner.",
        "Any deferred risk has a named mitigation owner and review date.",
        "Rollback messages can go out within minutes.",
      ],
      instruments: ["Launch gate scorecard", "Risk register", "Rollback comms template"],
      runSequence: [
        {
          phase: "Define gates",
          objective: "Set measurable go/no-go criteria before final launch week.",
          prompts: [
            "What do reliability, adoption and support need to look like before we launch?",
            "Which of these would stop the launch, and which are risks we can work around?",
          ],
          deliverable: "Launch gate scorecard with pass/fail criteria.",
        },
        {
          phase: "Assess risk",
          objective: "Write down the remaining risks, how bad each is, who owns it and the plan.",
          prompts: [
            "What could break in the first three days, and how fast would we know?",
            "What outside our team could sink the launch?",
          ],
          deliverable: "Risk register linked to monitoring and response owners.",
        },
        {
          phase: "Call the launch",
          objective: "Decide out loud, with the fallback message ready.",
          prompts: [
            "Who gives the final go, and who can stop it if things start going wrong?",
            "If we roll back, what do we tell customers and the team, and is it agreed ahead of time?",
          ],
          deliverable: "Signed go/no-go note and rollback communications packet.",
        },
      ],
      misuseCases: ["Launching on optimism without checking the pause line"],
    },
    {
      slug: "ops-capacity",
      title: "Ops capacity toolkit",
      whenToUse: "For when the team is carrying more than it can sustain.",
      byPosture: "Protect reliability work in a slowdown. When conditions improve, spare capacity can go into growth.",
      operatingOutcome: "A capacity plan that protects reliability and shows overload before it causes an incident.",
      decisionThisSession: "Cut, re-order, or re-staff work so the reliability floors hold.",
      tightenNow:
        "Hold new hires unless the role unblocks committed delivery, and move 10-20% of sprint capacity to reliability and churn defense.",
      loosenNow:
        "Loosen buffers where the stress indicators have stayed green for two cycles and reliability coverage is unchanged.",
      proceedThreshold:
        "Add scope when load stays inside the agreed band and someone is named each week to own delivery risk.",
      stopTrigger:
        "Stop adding roadmap scope when overload lasts two cycles or on-call load or service levels degrade.",
      reversalTrigger:
        "Go back to protecting capacity when service levels or on-call load cross their limits. Resume planned hiring after two improving weekly briefs.",
      decisionArtifact: "Capacity plan with a reliability-floor checklist and an escalation dashboard.",
      timeToRun: "60 minutes monthly plus weekly stress signal review.",
      recommendedParticipants:
        "Engineering manager, support/on-call owner, product counterpart, and operations/finance partner.",
      prepChecklist: [
        "Compile on-call load, incident trend, and delivery throughput for the last 4-6 weeks.",
        "List planned work that assumes additional capacity not yet staffed.",
        "Set the reliability floors you won't trade away in the next planning window.",
      ],
      successSignals: [
        "At least one overload source is removed or re-sequenced each cycle.",
        "A breached reliability floor starts roadmap triage the same week.",
        "Leadership can see capacity problems two sprints out.",
      ],
      instruments: ["Capacity stress test", "Service-level floor checklist", "Escalation dashboard"],
      runSequence: [
        {
          phase: "Measure load",
          objective: "Compare the work coming in with what the team can sustain.",
          prompts: [
            "Which teams are always stretched on on-call or delivery?",
            "Which commitments only work if everything goes right?",
          ],
          deliverable: "Capacity stress test by team with red/yellow/green status.",
        },
        {
          phase: "Protect the floors",
          objective: "Lock service and reliability floors before adding new scope.",
          prompts: [
            "Which service levels can't slip this quarter, whatever happens?",
            "When one of those slips, what planned work stops first?",
          ],
          deliverable: "Service-level floor checklist tied to roadmap rules.",
        },
        {
          phase: "Escalate early",
          objective: "Make overload visible before it causes incidents.",
          prompts: [
            "What could we watch each week that warns us about overload two sprints out?",
            "If a team is still overloaded after two cycles, who hears about it?",
          ],
          deliverable: "Escalation dashboard used in leadership review.",
        },
      ],
      misuseCases: ["Planning on normal capacity during a bad stretch"],
    },
    {
      slug: "claims",
      title: "Claims & positioning toolkit",
      whenToUse: "For when the marketing may promise more than the product delivers.",
      byPosture: "Claim what you can prove when conditions say slow down. When they improve, make the bolder claims you can monitor.",
      operatingOutcome: "Public claims you can back up, that someone watches after publishing and that are cheap to withdraw.",
      decisionThisSession: "Approve, revise, or pull each claim against what the product does today.",
      tightenNow: "Cut claims back to what works reliably today.",
      loosenNow: "Extend positioning for claims that already have monitoring in place.",
      proceedThreshold: "Proceed when each claim has a proof source, an owner and a monitoring condition.",
      stopTrigger: "Stop publishing or promoting any claim you can't verify in the product.",
      reversalTrigger: "Pull published copy when support tickets about unmet expectations cross the agreed level.",
      decisionArtifact: "Claims evidence table with approved language and a takedown response time.",
      timeToRun: "45 minutes for campaign reviews, 20 minutes for small claim changes.",
      recommendedParticipants:
        "Marketing lead, product lead, legal/risk reviewer, and support/reliability representative.",
      prepChecklist: [
        "Bring current external claims and map each one to measurable product behavior.",
        "Read recent support tickets for places customers expected something else.",
        "Collect legal/compliance constraints tied to market or vertical-specific language.",
      ],
      successSignals: [
        "Every published claim has a named evidence source and update owner.",
        "Support tickets about missed expectations fall after copy updates.",
        "Claim changes can be rolled back quickly when reliability drifts.",
      ],
      instruments: ["Claims evidence table", "Positioning sanity check", "Review checklist"],
      runSequence: [
        {
          phase: "Evidence claims",
          objective: "Match each public claim to what the product does and where that's proven.",
          prompts: [
            "What can we show today that backs up each headline claim?",
            "Which claims rely on things we haven't built yet?",
          ],
          deliverable: "Claims evidence table with confidence grade.",
        },
        {
          phase: "Challenge positioning",
          objective: "Read the wording the way a customer or a lawyer would.",
          prompts: [
            "If a skeptical buyer took this claim literally, what would they expect?",
            "Which wording invites legal, trust or support trouble we don't need?",
          ],
          deliverable: "Positioning sanity check with approved language edits.",
        },
        {
          phase: "Ship with controls",
          objective: "Publish with monitoring on and a quick way to correct it.",
          prompts: [
            "How would we know this claim is promising more than we deliver?",
            "If reliability slips, who decides to change or pull the claim?",
          ],
          deliverable: "Final review checklist naming the rollback owner and response time.",
        },
      ],
      misuseCases: ["Publishing AI claims without proof they hold in production"],
    },
  ],
  failureModes,
  failureModeDefinitions: [
    {
      slug: "regime-mismatch",
      title: "Planning for the wrong conditions",
      summary: "Working as if conditions are stable after demand, capital or investor risk appetite has already shifted.",
      trigger: "Metrics conflict because teams still use last quarter's assumptions.",
      symptoms: [
        "Roadmap and spend plans still push for growth while the signals get worse.",
        "Leadership sounds optimistic while teams quietly cut scope to protect reliability.",
        "Teams debate goals weekly because no one decision settles the trade-offs.",
      ],
      firstMoves: [
        "Publish one decision, with a confidence level and a review date.",
        "Line up hiring, roadmap scope and spend approvals with that decision before launching anything new.",
        "Write down what would change the decision.",
      ],
      linkedToolkits: [
        { label: "Decision rights toolkit", href: "/resources?toolkitQuery=decision-rights#toolkit-library" },
        { label: "Roadmap focus toolkit", href: "/resources?toolkitQuery=focus#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Decision routing", href: "/resources#more-tools" }],
    },
    {
      slug: "premature-scaling",
      title: "Premature scaling",
      summary: "Adding headcount, channel spend or platform complexity before demand is proven.",
      trigger: "Top-line signals look exciting, but retention and payback are still weak.",
      symptoms: [
        "Hiring plans assume growth continues even though cohorts don't last.",
        "Channel budgets grow faster than proof that conversion repeats.",
        "Teams add process to coordinate growth that hasn't settled yet.",
      ],
      firstMoves: [
        "Set a retention or payback bar that expansion has to clear first.",
        "Pause non-critical hiring and put the effort into proving repeat behavior.",
        "Report on the quality of demand each week as well as the volume.",
      ],
      linkedToolkits: [
        { label: "PMF toolkit", href: "/resources?toolkitQuery=pmf#toolkit-library" },
        { label: "Launch gates toolkit", href: "/resources?toolkitQuery=launch-gates#toolkit-library" },
      ],
      linkedConcepts: [{ label: "PMF decision routing", href: "/resources#more-tools" }],
    },
    {
      slug: "irreversibility",
      title: "Irreversibility",
      summary: "Making commitments that are expensive to unwind before you know enough.",
      trigger: "An expensive commitment is called urgent before anyone has tested its assumptions.",
      symptoms: [
        "Long vendor, hiring or architecture commitments happen before the pilot has finished.",
        "Teams can't describe a rollback path without major disruption.",
        "Meetings reward sounding sure over keeping options open.",
      ],
      firstMoves: [
        "Sort active decisions by reversibility and pause irreversible bets missing proof.",
        "Name a rollback owner and rollback conditions for each major launch.",
        "Move near-term work toward reversible experiments that teach you something quickly.",
      ],
      linkedToolkits: [
        { label: "Rollback planner toolkit", href: "/resources?toolkitQuery=rollback#toolkit-library" },
        { label: "Launch gates toolkit", href: "/resources?toolkitQuery=launch-gates#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Decision quality routing", href: "/resources#more-tools" }],
    },
    {
      slug: "proxy-lock-in",
      title: "Proxy lock-in",
      summary: "Chasing easy-to-measure metrics that have drifted away from what customers get.",
      trigger: "Teams ship fast against internal KPIs while customers get no more value.",
      symptoms: [
        "Success is measured by activity, while retained customer behavior goes unwatched.",
        "Product discussions focus on dashboard wins with little from actual users.",
        "The roadmap resists correction because the proxy metric still rises.",
      ],
      firstMoves: [
        "Pick one core value metric tied to repeat usage and drop the proxy-only scorecards.",
        "Require every roadmap bet to state the customer behavior it should change.",
        "Audit the top dashboard metrics and retire any with no link to an outcome.",
      ],
      linkedToolkits: [
        { label: "Roadmap focus toolkit", href: "/resources?toolkitQuery=focus#toolkit-library" },
        { label: "PMF toolkit", href: "/resources?toolkitQuery=pmf#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Measurement routing", href: "/resources#more-tools" }],
    },
    {
      slug: "feedback-latency",
      title: "Feedback latency",
      summary: "What people need to know arrives after they've decided, so the same mistakes repeat.",
      trigger: "Product and market signals arrive after planning and budget decisions are locked.",
      symptoms: [
        "Incident, churn or adoption problems surface weeks after release decisions.",
        "Each team keeps its own dashboards and review schedule.",
        "Executives review old snapshots and miss the current trend.",
      ],
      firstMoves: [
        "Review the leading indicators for adoption, retention, and reliability more often.",
        "Write one cross-functional decision brief each week, with dates on the data.",
        "Assign owners for stale data and say how fresh each important signal has to be.",
      ],
      linkedToolkits: [
        { label: "Ops capacity toolkit", href: "/resources?toolkitQuery=ops-capacity#toolkit-library" },
        { label: "Roadmap focus toolkit", href: "/resources?toolkitQuery=focus#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Signal interpretation routing", href: "/resources#more-tools" }],
    },
    {
      slug: "portfolio-thrash",
      title: "Portfolio thrash",
      summary: "Priorities change so often that work keeps starting and little gets finished.",
      trigger: "Leadership changes priorities every cycle without saying what stops or starts.",
      symptoms: [
        "Initiatives restart under a new name with the same unresolved dependencies.",
        "Teams carry too many in-flight bets and finish very few.",
        "Roadmaps are rewritten as reactions to the latest news.",
      ],
      firstMoves: [
        "Set a work-in-progress limit for strategic initiatives, and finish one before starting the next.",
        "Publish a keep/pause/accelerate decision with an owner and next review date.",
        "Ask for clear proof before adding a new priority.",
      ],
      linkedToolkits: [
        { label: "Roadmap focus toolkit", href: "/resources?toolkitQuery=focus#toolkit-library" },
        { label: "Decision rights toolkit", href: "/resources?toolkitQuery=decision-rights#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Execution routing", href: "/resources#more-tools" }],
    },
    {
      slug: "governance-theater",
      title: "Governance theater",
      summary: "Meetings and sign-offs that look like control but don't improve decisions.",
      trigger: "Review meetings multiply, yet nobody is sure who decides.",
      symptoms: [
        "Approvals happen in many meetings, but nobody owns the final decision or follow-through.",
        "Status updates take up the governance time and risk decisions get deferred.",
        "Teams escalate to be seen, and nothing gets unblocked.",
      ],
      firstMoves: [
        "Write down who decides, advises and executes in each area.",
        "Rebuild governance meetings around decisions, owners and deadlines.",
        "Track unresolved decisions as operational risk.",
      ],
      linkedToolkits: [
        { label: "Decision rights toolkit", href: "/resources?toolkitQuery=decision-rights#toolkit-library" },
        { label: "Ops capacity toolkit", href: "/resources?toolkitQuery=ops-capacity#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Governance routing", href: "/resources#more-tools" }],
    },
    {
      slug: "fragility-under-stress",
      title: "Fragility under stress",
      summary: "Systems and teams work well in normal conditions but fail when load or volatility spikes.",
      trigger: "Small shocks cause large outages, delivery delays or stalled decisions.",
      symptoms: [
        "Reliability incidents repeatedly consume roadmap capacity.",
        "On-call and support teams become the hidden bottleneck for delivery.",
        "Leadership trust drops because bad surprises keep happening.",
      ],
      firstMoves: [
        "Reserve reliability capacity and don't let the roadmap take it.",
        "Run stress scenarios for people, systems, and vendor dependencies.",
        "Set minimum operating standards that must hold before new launches proceed.",
      ],
      linkedToolkits: [
        { label: "Ops capacity toolkit", href: "/resources?toolkitQuery=ops-capacity#toolkit-library" },
        { label: "Rollback planner toolkit", href: "/resources?toolkitQuery=rollback#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Reliability routing", href: "/resources#more-tools" }],
    },
    {
      slug: "complexity-debt",
      title: "Complexity debt",
      summary: "Process, architecture and coordination pile up until simple changes take too long.",
      trigger: "Simple changes need too many teams, approvals or brittle systems.",
      symptoms: [
        "Cycle time rises and the results are no better.",
        "Teams duplicate solutions because shared platforms are too hard to use or evolve.",
        "Operational work grows because systems depend on each other in ways nobody tracked.",
      ],
      firstMoves: [
        "List the places coordination keeps snagging and remove one layer each cycle.",
        "Simplify first wherever most work is waiting.",
        "Set architecture rules that block new complexity without a plan to retire it.",
      ],
      linkedToolkits: [
        { label: "Roadmap focus toolkit", href: "/resources?toolkitQuery=focus#toolkit-library" },
        { label: "Ops capacity toolkit", href: "/resources?toolkitQuery=ops-capacity#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Architecture and execution routing", href: "/resources#more-tools" }],
    },
    {
      slug: "risk-externalization",
      title: "Risk externalization",
      summary: "Short-term gains that come from shifting risk onto customers, partners or frontline teams.",
      trigger: "Launches or messaging promise customers more than the product delivers.",
      symptoms: [
        "Claims are marketed before anyone checks the product can deliver them.",
        "Support and legal teams keep dealing with promises that could have been avoided.",
        "Escalations are handled one at a time and the root cause never reaches planning.",
      ],
      firstMoves: [
        "Check top public claims against what the product does now, and remove overstatements quickly.",
        "Require launch readiness checks that cover support, trust and rollback.",
        "Track the gap between what is promised and what is delivered in weekly reviews.",
      ],
      linkedToolkits: [
        { label: "Claims integrity toolkit", href: "/resources?toolkitQuery=claims#toolkit-library" },
        { label: "Launch gates toolkit", href: "/resources?toolkitQuery=launch-gates#toolkit-library" },
      ],
      linkedConcepts: [{ label: "Trust and risk routing", href: "/resources#more-tools" }],
    },
  ],
} as const;
