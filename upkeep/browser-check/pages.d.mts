export type Probe = {
  path: string;
  status: number;
  heading: string;
  headingShown: boolean;
  styled: boolean;
  sideways: number;
  brokenImages: number;
  theme: string;
  width: number;
};
export type Problem = { page: string; size: string; what: string };
export type Report = {
  version: number;
  browser: string;
  startedAt: string;
  finishedAt: string;
  checked: number;
  problems: Problem[];
  error?: string;
};

export const SITE: string;
export const PAGES: string[];
export const PRESS_ON: string;
export const SIZES: { name: string; width: number; height: number }[];
export function probePage(): Probe;
export function pressTheme(): "missing" | "pressed";
export function tryThemeButton(page: {
  press: () => Promise<string>;
  readTheme: () => Promise<string>;
  pause: (ms: number) => Promise<unknown>;
}): Promise<string | null>;
export function judgePage(probe: Probe | null, scriptErrors?: string[]): string[];
export function buildReport(run: { browser: string; startedAt: Date; checked: number; problems: Problem[]; error?: string }): Report;
