import { getDatabase } from "@/lib/db";
import { backgroundJobs } from "@/db/schema";

export interface BackgroundJob {
  kind: string;
  payload: Record<string, unknown>;
}

export interface BackgroundJobDispatcher {
  dispatch(job: BackgroundJob): Promise<void>;
}

export interface QueueBinding {
  send(message: BackgroundJob): Promise<void>;
}

export class LocalBackgroundJobDispatcher implements BackgroundJobDispatcher {
  async dispatch(job: BackgroundJob) {
    const db = getDatabase();
    if (!db) throw new Error("DATABASE_URL is required to dispatch background work.");
    await db.insert(backgroundJobs).values(job);
  }
}

export class CloudBackgroundJobDispatcher implements BackgroundJobDispatcher {
  constructor(private readonly queue: QueueBinding) {}
  async dispatch(job: BackgroundJob) { await this.queue.send(job); }
}
