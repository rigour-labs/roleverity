export type CapacityReason =
  | "daily_limit"
  | "monthly_budget"
  | "provider_unavailable"
  | "feature_disabled";

export class CapacityError extends Error {
  constructor(
    public readonly reason: CapacityReason,
    message: string,
    public readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "CapacityError";
  }
}
