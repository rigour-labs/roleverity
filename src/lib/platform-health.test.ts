import { describe,expect,it,vi } from "vitest";
import { getRuntimeConfig } from "./config";
import { formatBytes,getPlatformResourceStatuses } from "./platform-health";

describe("platform resource health",()=>{
  it("formats measured database storage",()=>{
    expect(formatBytes(1_572_864)).toBe("1.5 MB");
  });

  it("reports live local services without placeholder unavailable states",async()=>{
    const config=getRuntimeConfig({AI_PROVIDER:"ollama",OLLAMA_BASE_URL:"http://ollama:11434",OLLAMA_MODEL:"qwen3:4b",NOTIFICATION_PROVIDER:"in_app"} as unknown as NodeJS.ProcessEnv);
    const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({models:[{name:"qwen3:4b"}]}),{status:200}));
    const statuses=await getPlatformResourceStatuses({databaseBytes:1_572_864,usage:[],config,fetcher});
    expect(statuses.map(item=>[item.name,item.state])).toEqual([
      ["Application runtime","Healthy"],
      ["PostgreSQL","Connected"],
      ["Configured AI provider","Ready"],
      ["Email delivery","Not enabled"],
    ]);
    expect(statuses[1].detail).toContain("1.5 MB");
  });
});
