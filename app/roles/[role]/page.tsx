import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../../lib/navigation/breadcrumbs";
import { toRoute } from "../../../lib/navigation/routeType";
import { buildCanonicalUrl, buildPageMetadata } from "../../../lib/seo";
import {
  decisionAreaLabel,
  formatBoundedDecisionAction,
  formatBoundedDecisionReverse,
  formatBoundedDecisionThreshold,
} from "../../../lib/report/decisions/boundedDecisionRules";
import { askForThisWeek, findRole, formatRoleBriefText, paybackBarLine } from "../../../lib/report/company/companyRoles";
import { conditionQuestionForRole, workSituationsForRole } from "../../../lib/report/company/workQuestions";
import { buildRolePageStructuredData } from "../../../lib/seo/pageStructuredData";
import { RoleDecisionsSection, WeekConditionsLines } from "../../companies/companyPageSections";
import { loadWeekConditions } from "../../companies/loadCompanyPage";
import { ContentMeasurementTracker } from "../../components/contentMeasurementTracker";
import { JsonLdScript } from "../../components/jsonLdScript";
import { ActionLink } from "../../components/ui/actionLink";
import { Breadcrumbs } from "../../components/ui/breadcrumbs";
import { ContentPageShell } from "../../components/ui/contentPageShell";
import { MondayCallCta } from "../../components/mondayCallCta";
import { LeadershipQuestionsSection } from "../leadershipQuestionsSection";
import { ConditionQuestionsSection, WorkSituationsSection } from "../workQuestionsSections";
import { getRoleResources } from "../../../lib/report/company/roleResources";

type Params = { role: string };

export const dynamicParams = true;
export const revalidate = 3600;

/* The role first, as on the company pages: a result list cuts a long title from the end. */
const titleFor = (title: string) => `${title}: what to ask for this week`;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const role = findRole((await params).role);
  if (!role) return {};
  const { stale } = await loadWeekConditions();
  const metadata = buildPageMetadata({
    title: titleFor(role.title),
    /* Inside a result line for every role (2026-11-26): the longest label ran 209 characters. */
    description: `Should ${role.label} ask for a raise, more headcount or a slower roadmap now? This week's conditions and what to ask leadership.`,
    path: `/roles/${role.slug}`,
    imageAlt: titleFor(role.title),
  });
  if (stale) metadata.robots = { index: false, follow: true };
  return metadata;
}

export default async function RolePage({ params }: { params: Promise<Params> }) {
  const role = findRole((await params).role);
  if (!role) notFound();

  const { conditions, regime, rules, scores } = await loadWeekConditions();
  const path = `/roles/${role.slug}` as const;
  const roleQuestion = conditionQuestionForRole(role.slug, regime);
  const { leadershipGuidance, toolkits } = getRoleResources(role.slug);
  const roleRules = role.areas.flatMap((area) => rules.filter((rule) => rule.area === area));
  const askFor = askForThisWeek(role, regime);
  const paybackBar = paybackBarLine(regime);
  const copySummary = formatRoleBriefText({
    role,
    conditionsLabel: conditions.label,
    recordDateLabel: conditions.recordDateLabel,
    askFor,
    paybackBar,
    ruleLines: roleRules.map((rule) => ({
      areaLabel: decisionAreaLabel(rule.area),
      action: formatBoundedDecisionAction(rule),
      pauseIf: formatBoundedDecisionThreshold(rule),
      resumeWhen: formatBoundedDecisionReverse(rule),
    })),
    permalink: buildCanonicalUrl(path),
  });
  return (
    <ContentPageShell data-content-measurement-root={path}>
      <ContentMeasurementTracker pagePath={path} cluster="authority" intent="vp-product" />
      <JsonLdScript data={buildRolePageStructuredData({ path, title: titleFor(role.title), role: role.title, trail: [{ name: role.title, path }], dateModifiedIso: conditions.recordDateIso })} />
      <Breadcrumbs
        items={toVisibleBreadcrumbs(
          buildGroupBreadcrumbs(toRoute(path), [
            { name: role.title, path: toRoute(path) },
          ]),
        )}
      />
      <section className="weather-page-sky space-y-3" data-regime={regime}>
        <h1 className="text-fluid-2xl font-semibold text-slate-100">What {role.label} can ask for this week</h1>
        {/* The question the page answers, then the week it answers it in. A second sentence
            listed what the page goes on to show (2026-11-11). */}
        <p className="text-sm text-slate-300">Is now a good time to ask for a raise, more headcount, or a slower roadmap?</p>
        <WeekConditionsLines conditions={conditions} />
      </section>
      <RoleDecisionsSection
        role={role}
        askFor={askFor}
        paybackBar={paybackBar}
        rules={roleRules}
        scores={scores}
        copySummary={copySummary}
      />
      <ConditionQuestionsSection regime={regime} questions={roleQuestion ? [roleQuestion] : []} pagePath={path} />
      <WorkSituationsSection situations={workSituationsForRole(role.slug)} pagePath={path} />
      <LeadershipQuestionsSection role={role} pagePath={path} />
      <section className="weather-panel space-y-4 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Leadership guides and worksheets</h2>
        <div className="weather-switch gap-6 [--col-min:18rem]">
          {leadershipGuidance ? (
            <div className="space-y-2">
              <h3 className="type-eyebrow text-slate-300">Leadership guide</h3>
              <p className="text-xs text-slate-400">
                {leadershipGuidance.tagline}
              </p>
              <ActionLink href={`/resources?stakeholder=${leadershipGuidance.stakeholderSlug}`} variant="pill">
                {leadershipGuidance.stakeholderTitle} &rarr;
              </ActionLink>
            </div>
          ) : null}
          {toolkits.length > 0 ? (
            <div className="space-y-2">
              <h3 className="type-eyebrow text-slate-300">Worksheets</h3>
              <div className="flex flex-wrap gap-2">
                {toolkits.map((toolkit) => (
                  <ActionLink key={toolkit.slug} href={`/toolkits/${toolkit.slug}`} variant="pill">
                    {toolkit.title.replace(/ toolkit$/i, "")}
                  </ActionLink>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>
      <MondayCallCta lead="Get these conditions and what they mean for each area every Monday, plus a note the day they change." />
    </ContentPageShell>
  );
}
