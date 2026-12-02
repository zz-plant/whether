import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buildGroupBreadcrumbs, toVisibleBreadcrumbs } from "../../../../lib/navigation/breadcrumbs";
import { toRoute } from "../../../../lib/navigation/routeType";
import { buildScopedVariantDecisionAdjustment } from "../../../../lib/report/boundedDecisionRules";
import { askForThisWeek, findRole, paybackBarLine } from "../../../../lib/report/companyRoles";
import { findRoleStage, ROLE_STAGES, stageForWorkers } from "../../../../lib/report/roleStages";
import { buildPageMetadata } from "../../../../lib/seo";
import { buildRolePageStructuredData } from "../../../../lib/seo/pageStructuredData";
import { RoleDecisionsSection, WeekConditionsLines } from "../../../companies/companyPageSections";
import { loadWeekConditions } from "../../../companies/loadCompanyPage";
import { ContentMeasurementTracker } from "../../../components/contentMeasurementTracker";
import { JsonLdScript } from "../../../components/jsonLdScript";
import { ActionLink } from "../../../components/ui/actionLink";
import { Breadcrumbs } from "../../../components/ui/breadcrumbs";
import { ContentPageShell } from "../../../components/ui/contentPageShell";
import { LeadershipQuestionsSection } from "../../leadershipQuestionsSection";
import { RoleStageSection } from "../../roleStageSection";

type Params = { role: string; stage: string };

export const dynamicParams = true;
export const revalidate = 3600;

/* The role first, as on the company pages: a result list cuts a long title from the end. */
const titleFor = (title: string, atCompanies: string) => `${title} at ${atCompanies}: what to ask for this week`;

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { role: roleSlug, stage: stageSlug } = await params;
  const role = findRole(roleSlug);
  const stage = findRoleStage(stageSlug);
  if (!role || !stage) return {};
  const { stale } = await loadWeekConditions();
  const { atCompanies } = stageForWorkers(stage);
  const metadata = buildPageMetadata({
    title: titleFor(role.title, atCompanies),
    /* Inside a result line for every role and stage (2026-11-26): the longest ran 202 characters. */
    description: `Should ${role.label} at ${atCompanies} ask for a raise or more headcount? This week's conditions and the rule at this stage.`,
    path: `/roles/${role.slug}/${stage}`,
    imageAlt: titleFor(role.title, atCompanies),
  });
  if (stale) metadata.robots = { index: false, follow: true };
  return metadata;
}

export default async function RoleStagePage({ params }: { params: Promise<Params> }) {
  const { role: roleSlug, stage: stageSlug } = await params;
  const role = findRole(roleSlug);
  const stage = findRoleStage(stageSlug);
  if (!role || !stage) notFound();

  const { conditions, regime, thresholds, scores } = await loadWeekConditions();
  const { atCompanies, beforeRole } = stageForWorkers(stage);
  const title = titleFor(role.title, atCompanies);
  const rolePath = `/roles/${role.slug}` as const;
  const path = `/roles/${role.slug}/${stage}` as const;
  const stageName = `${atCompanies.charAt(0).toUpperCase()}${atCompanies.slice(1)}`;
  return (
    <ContentPageShell data-content-measurement-root={path}>
      <ContentMeasurementTracker pagePath={path} cluster="authority" intent="vp-product" />
      <JsonLdScript
        data={buildRolePageStructuredData({
          path,
          title,
          role: role.title,
          trail: [
            { name: role.title, path: rolePath },
            { name: stageName, path },
          ],
          dateModifiedIso: conditions.recordDateIso,
        })}
      />
      <Breadcrumbs
        items={toVisibleBreadcrumbs(
          buildGroupBreadcrumbs(toRoute(path), [
            { name: role.title, path: toRoute(rolePath) },
            { name: stageName, path: toRoute(path) },
          ]),
        )}
      />
      <section className="weather-panel space-y-2 px-6 max-sm:px-0 py-6">
        {/* The stage before the role: "What data analysts and scientists at seed-stage companies
            can ask for this week" ran to four lines on a phone (2026-12-02). The title keeps the
            role first, for a result list that cuts from the end. */}
        <h1 className="text-fluid-2xl font-semibold text-slate-100">What {beforeRole} {role.label} can ask for this week</h1>
        {/* The question the page answers, then the week it answers it in. A second sentence
            listed what the page goes on to show (2026-11-11). */}
        <p className="text-sm text-slate-300">Is now a good time to ask for a raise or more headcount at this stage?</p>
        <WeekConditionsLines conditions={conditions} />
      </section>
      <RoleStageSection
        atCompanies={atCompanies}
        askFor={role.atStage[stage]}
        adjustment={buildScopedVariantDecisionAdjustment({ mode: stage, thresholds, scores })}
      />
      <RoleDecisionsSection
        role={role}
        askFor={askForThisWeek(role, regime)}
        paybackBar={paybackBarLine(regime)}
        /* The role's own page prints the area rules and the runway answers, once. */
        rules={[]}
      />
      <LeadershipQuestionsSection role={role} stage={stage} pagePath={path} answersHref={`${rolePath}#runway-answers`} />
      {/* The same role at the other stages, for a reader who landed on the wrong one. The
          brief is in the conditions lines and the role's own page is the breadcrumb's. Nine
          other roles at this stage went too: a reader looks up their own role (2026-11-11). */}
      <section className="weather-panel space-y-3 px-6 max-sm:px-0 py-6">
        <h2 className="text-lg font-semibold text-slate-100">Where to go next</h2>
        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          {ROLE_STAGES.filter((other) => other !== stage).map((other) => (
            <ActionLink key={other} href={`/roles/${role.slug}/${other}`} variant="pill">
              At {stageForWorkers(other).atCompanies}
            </ActionLink>
          ))}
        </div>
      </section>
    </ContentPageShell>
  );
}
