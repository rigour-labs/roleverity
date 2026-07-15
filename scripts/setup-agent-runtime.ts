import { setupAgentCheckpointer } from "../src/lib/agents/checkpointer";

async function main(){const saver=await setupAgentCheckpointer();await saver.end();console.log("Agent runtime schema is ready.");}
main().catch((error)=>{console.error(error);process.exitCode=1;});
