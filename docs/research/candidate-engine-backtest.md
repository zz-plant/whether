# Candidate engine backtest (2026-12-16)

Research only. Nothing here changes the live engine (`engine-2026-10-21`), the published record, or any page.
Code: `lib/research/candidateEngine.ts` (the candidate), `scripts/research/candidateEngineBacktest.ts`
(the replay; `bun run scripts/research/candidateEngineBacktest.ts --months` prints every month).

## Answer

**Don't switch to this candidate.** It fixes the saturated funding-pressure score and reads 2019 and
2004–07 better, but on the years it was not built on it misses the 2008 crisis completely, and against
venture deal data it predicts no better than the live engine. The live engine's problems are real; this
design is not the fix. The next attempt needs inflation and credit-spread history in the bundled data.

## 1. What the candidate changes

The live engine's four problems, and the candidate's answer to each:

| Live engine | Candidate (`candidate-2026-12-16`) |
| --- | --- |
| Funding pressure: rate ramp 0–90 points across a 3.5%–4.0% bill, pinned above ~4% | Three parts on 0–100: rate level on a 0.5%–6.0% ramp (40%), rate against its own five-year mean in standard deviations (30%), Chicago Fed NFCI (30%) |
| Risk appetite: the 10y−2y curve, with capped VIX/VC/layoff penalties | Half the VIX (one-month average; 12 reads 100, 32 reads 0), half the same curve score |
| A second z-score policy layer that never sets the label | One engine; these two scores set the label |
| ~40 hand constants, some set with 2022 in view | 9 round constants and 5 weights, set before any outcome was looked at |

Quadrant lines at 50 and 50, the middle of each scale. The live state machine is reused unchanged, so
confirmation and shock rules are the same. Bill rate = mean of the one- and three-month bills.

**Inputs.** Only what `data/time_machine_cache.json` holds back to 1990: bills, 2y and 10y yields, VIX,
NFCI. There is no inflation or credit-spread history in the repo and FRED could not be reached from
the session that ran this, so "rate against inflation" became "rate against its own last five years",
and NFCI (which carries spreads, leverage and funding markets) stands in for spreads.

**Same inputs.** Before scoring, the replay reproduces the published record from the same file: all
443 month-ends, label and both scores. The live engine is shown two ways: as published (month-ends
seeded with the weekly walk's state) and on month-ends only, which is the threading the candidate gets,
because no weekly history exists before 2012.

## 2. Periods

| Period | Role |
| --- | --- |
| 1990–2011 | **Held out.** Neither engine was set on it (the live engine's record starts 2012). |
| 2012–2019 | Scored history. |
| 2020–2026 | Scored history, including 2022, which the live engine was tuned on in hindsight. |

The candidate's constants were fixed before running anything. The "lower" variant in §6 was added
after seeing the 2008 result, so 2008 is not held out for it.

## 3. How often each changes label

| | Live (published) | Live (month-ends) | Candidate |
| --- | --- | --- | --- |
| 1990–2011 | 15 | 15 | 13 |
| 2012–2019 | 1 | 1 | 0 |
| 2020–2026 | 7 | 6 | 6 |

Share of months at the funding-pressure ceiling (live score ≥ 90; candidate bill ≥ 6.0%):

| | Live | Candidate |
| --- | --- | --- |
| 1990–2011 | 50% | 8% |
| 2020–2026 | 49% | 0% |

The candidate agrees with the published label in 69% of held-out months, 86% of 2012–2019 and 64% of
2020–2026.

**Change dates since 2012.**
Live (published): Stormy Dec 2018, Sunny Dec 2020, Stormy Mar 2022, Freezing Aug 2022, Cloudy May 2025,
Sunny Dec 2025, Cloudy Sep 2026, Freezing Nov 2026.
Candidate: Stormy Mar 2020, Sunny Dec 2020, Stormy Mar 2022, Freezing Sep 2022, Cloudy Dec 2023,
Sunny May 2025.

**Now (Nov 30, 2026).** Live: Freezing, funding pressure 94, risk appetite 45. Candidate: funding
pressure 47, risk appetite 45. Its raw quadrant is Stormy; the machine still shows Sunny, waiting for
a second month. The two disagree most on whether money is tight right now: the bill (4.3%) is a little
above its five-year average and the NFCI is loose (−0.42), so the candidate does not read it as tight.

## 4. Known turns

Six months before onset to a year after (19 months): the label six months before, the first Freezing
or Stormy month, and how many of the 19 were Freezing or Stormy.

| Turn | Live (published) | Candidate |
| --- | --- | --- |
| Dot-com bust, Nasdaq peak Mar 2000 *(held out)* | already Freezing; 16/19 | already Stormy; 19/19 |
| Financial crisis, Lehman Sep 2008 *(held out)* | Sunny; Stormy Sep 2008; 13/19 | **never; 0/19** |
| COVID shock, Mar 2020 | already Stormy (inverted curve); 15/19 | Sunny; Stormy Mar 2020; 9/19 |
| 2022 pullback, VC deal value peak 2021Q4 | Sunny; Stormy Mar 2022; 11/19 | Sunny; Stormy Mar 2022; 11/19 |

Held-out climates, share of months labeled Freezing or Stormy (higher is right for cold, lower is
right for warm):

| Climate (held out) | Live | Candidate |
| --- | --- | --- |
| 1990–91 recession (cold) | 44% | 22% |
| Late-90s boom (warm) | 48% | 44% |
| Dot-com bust, Oct 2000–Jun 2003 (cold) | 9% | 21% |
| 2004–07 expansion (warm) | 48% | **0%** |
| Financial crisis, Sep 2008–Dec 2009 (cold) | **94%** | **0%** |

These climates are dated from widely recorded history, not a dataset, so they are a weaker test than
§5.

**Why the candidate misses 2008.** Rate cuts took the bill to zero, so two of its three funding-pressure
parts read loose and the NFCI part alone could not lift it over 50. On risk appetite the VIX part read 0
and the cut-steepened curve read 100, so the average sat exactly on the line at 50 for seven months.
The state machine does not move on a reading that close to the line. Part knife-edge, part design: an
average lets a steep curve cancel a panic.

## 5. Venture deal data (2012 on)

Same dataset and definitions as the premise test (`docs/research/premise-test-results.md`): PitchBook-NVCA
US deal value and count, log year-over-year growth.

Spearman of the climate (risk appetite − funding pressure) with deal-value growth k quarters later:

| | k = −2 | 0 | +2 | +4 | +6 |
| --- | --- | --- | --- | --- | --- |
| Live | 0.20 | 0.23 | 0.19 | 0.01 | −0.20 |
| Candidate | 0.21 | 0.25 | 0.23 | 0.04 | −0.19 |

Both move with deal growth at the same time and lose it within a year. Neither leads.

Premise statistic: mean forward growth (quarters s+2 to s+4), not-Sunny quarters minus Sunny quarters,
with 95% block-bootstrap intervals (block 8, 10,000 resamples, the registered seed). Negative is the
direction the product claims.

| 2012–2026 | Not-Sunny quarters | Deal value | Deal count |
| --- | --- | --- | --- |
| Live (published) | 19 of 51 | −0.11 (−0.47 to 0.21) | −0.08 (−0.20 to 0.05) |
| Candidate | 14 of 51 | −0.06 (−0.52 to 0.41) | −0.08 (−0.22 to 0.16) |

Every interval includes zero. In 2012–2019 the candidate was Sunny every quarter, so that half cannot
be scored for it at all; 2020–2026 alone gives the two engines the same numbers (−0.03 value, −0.14
count), because they are not-Sunny in the same 14 quarters.

## 6. The "lower" variant (not held out for 2008)

Same candidate, risk appetite = the lower of the VIX part and the curve part instead of their average.
Added after §4, so treat it as a lead for a next registered test, not a result.

It calls the 2008 crisis (100% of months), the dot-com bust (73%) and 1990–91 (78%). It also brings
back what the live engine gets wrong: Stormy from Aug 2019, 43% cold in the 2004–07 expansion, and a
one-month Stormy in Mar 2026. Premise statistic 2012–2026: +0.03 value, −0.03 count, both inside noise.

## 7. Where the candidate is worse

- Misses the 2008 financial crisis on held-out data (0 of 16 months), where the live engine is 94%.
- Reads all of 2012–2019 as Sunny, so it gives nothing to test the product's claim on in that half.
- Calls COVID only in Mar 2020, the month it hit; the live engine was already Stormy, though for a
  reason (an inverted curve) that would have given the same call with no pandemic.
- No better against venture deal data, in lead/lag or the premise statistic.

## 8. Where it is better

- Funding pressure never pins: 0% of 2020–2026 at the ceiling against 49%, so a move in rates shows.
- Reads 2004–07 as warm (0% cold against 48%) and 2019 as Sunny, when deal count was still growing.
- Leaves Freezing in Dec 2023, two quarters before deal value growth turned positive (2024Q2); the live
  engine stays until May 2025.
- One engine, with each constant's reading stated beside it.

## 9. Next step, if wanted

Bundle CPI and an investment-grade credit spread (FRED CPIAUCSL and BAA10Y) back to 1990 in the next data
rebuild, then pre-register a real-rate funding pressure and a spread-plus-VIX risk appetite with the
"lower" rule, holding out 1990–2011 before any run. The live engine stays as it is until a candidate
beats it there.
