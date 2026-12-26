import { z } from "zod";

const feedbackEventSchema = z
  .object({
    surface: z.enum(["ask"]),
    choice: z.enum(["up", "down"]),
    reason: z.enum(["Wrong number", "Missing source", "Unclear", "Too slow"]).nullable(),
  })
  .strict();

type FeedbackEvent = z.infer<typeof feedbackEventSchema>;

/** Strict so the question text can never ride along with an answer rating. */
export const isFeedbackEvent = (value: unknown): value is FeedbackEvent => feedbackEventSchema.safeParse(value).success;
