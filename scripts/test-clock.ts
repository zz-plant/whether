/**
 * Runs the suite as if it were a later day: `bun run test:ahead` (six months), or
 * `WHETHER_TEST_DAYS_AHEAD=30 bun run test`.
 *
 * Cloudflare runs the suite on every push, and the site publishes its brief by pushing. So a
 * test that passes only until some date stops every deploy and every brief from that date,
 * with nobody having changed anything. On 2026-12-22 three did, the first from 2027-01-17: a
 * fixture filing that turned 200 days old. `bun run check` and the pre-push hook run this, so
 * such a test stops the push that adds it; pin the clock (`setSystemTime`) where it fails.
 *
 * Loaded by the preload in scripts/test-network-guard.ts, and does nothing without the variable.
 */
const daysAhead = Number(process.env.WHETHER_TEST_DAYS_AHEAD ?? "0");

/** True while the suite is running on a moved clock, for the one test that is about today. */
export const isClockMoved = () => Number.isFinite(daysAhead) && daysAhead > 0;

/** A test that sets the time itself keeps the time it set: only the real clock is moved. */
const isSetByTest = (now: number) => Math.abs(now - (performance.timeOrigin + performance.now())) > 60_000;

export const installTestClock = () => {
  if (!isClockMoved()) return;
  const RealDate = Date;
  const movedNow = () => {
    const now = RealDate.now();
    return isSetByTest(now) ? now : now + daysAhead * 24 * 60 * 60 * 1000;
  };
  /* `now` is a property of a subclass, so a test may assign `Date.now` and put it back. */
  class MovedDate extends RealDate {
    static override now() {
      return movedNow();
    }
  }
  Reflect.set(globalThis, "Date", new Proxy(MovedDate, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length === 0 ? [movedNow()] : args, newTarget),
  }));
};
