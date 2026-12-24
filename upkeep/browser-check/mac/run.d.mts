import type { Problem, Report } from "../pages.mjs";

export type Bucket = { get(key: string): Promise<Buffer | null>; put(key: string, body: string): Promise<unknown> };
type Seen = { browser: string; checked: number; problems: Problem[] };

export function fetchBackup(options: { bucket: Bucket; folder: string; now?: Date }): Promise<"saved" | "already here">;
export function main(options?: {
  force?: boolean;
  home?: string;
  now?: Date;
  bucket?: Bucket;
  check?: () => Promise<Seen>;
}): Promise<{ report: Report; backup: string } | null>;
