export type PlanTier = "free" | "premium";

function parsePlanTier(value: string | undefined): PlanTier {
  return value?.toLowerCase() === "premium" ? "premium" : "free";
}

function parsePositiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return Math.floor(parsed);
}

export const featureFlags = {
  planTier: parsePlanTier(import.meta.env.VITE_PLAN_TIER),
  freeChatLimit: parsePositiveInt(import.meta.env.VITE_FREE_CHAT_LIMIT, 3)
};
