export type JobState = "DRAFT" | "AWAITING_PAYMENT" | "UNDER_REVIEW" | "REVISION_REQUIRED" | "SCHEDULED" | "PUBLISHED" | "EXPIRED" | "REJECTED";
export type PaymentState = "PENDING" | "PAID" | "REJECTED";

const transitions: Record<JobState, JobState[]> = {
  DRAFT: ["AWAITING_PAYMENT"],
  AWAITING_PAYMENT: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["REVISION_REQUIRED", "SCHEDULED", "REJECTED"],
  REVISION_REQUIRED: ["UNDER_REVIEW"],
  SCHEDULED: ["PUBLISHED"],
  PUBLISHED: ["UNDER_REVIEW", "EXPIRED"],
  EXPIRED: [],
  REJECTED: [],
};

export function canTransition(from: JobState, to: JobState) { return transitions[from].includes(to); }
export function canPublish(state: JobState, payment: PaymentState, approved: boolean) { return state === "SCHEDULED" && payment === "PAID" && approved; }
export function autopostIdempotencyKey(jobId: string, publicationVersion: number, channelId: string) { return `${jobId}:${publicationVersion}:${channelId}`; }
