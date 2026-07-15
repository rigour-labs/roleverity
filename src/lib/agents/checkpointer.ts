import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

let checkpointer: PostgresSaver | undefined;

export function getAgentCheckpointer() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required for durable agent execution.");
  checkpointer ??= PostgresSaver.fromConnString(connectionString, { schema:"agent_runtime" });
  return checkpointer;
}

export async function setupAgentCheckpointer() {
  const saver = getAgentCheckpointer();
  await saver.setup();
  return saver;
}
