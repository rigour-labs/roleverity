import { z } from "zod";

const schema=z.object({
  DEPLOYMENT_TARGET:z.enum(["local","cloud"]).default("local"), DATABASE_DRIVER:z.enum(["postgres","neon"]).default("postgres"),
  AI_PROVIDER:z.enum(["ollama","cloudflare","openai"]).default("ollama"),
  DOCUMENT_STORE:z.enum(["filesystem","none","r2"]).default("filesystem"), NOTIFICATION_PROVIDER:z.enum(["in_app","resend"]).default("in_app"),
  MONTHLY_AI_BUDGET_CENTS:z.coerce.number().int().min(0).default(0), DAILY_AI_ACTION_LIMIT:z.coerce.number().int().positive().default(10),
  DATABASE_URL:z.string().optional(), OLLAMA_BASE_URL:z.string().url().default("http://127.0.0.1:1154"), OLLAMA_MODEL:z.string().default("qwen3:4b"),
  OPENAI_API_KEY:z.string().optional(), OPENAI_MODEL:z.string().default("gpt-5.6-luna"), RESEND_API_KEY:z.string().optional(), RESEND_FROM:z.string().optional(),
  LOCAL_DATA_DIR:z.string().default(".data"),
  APP_ORIGIN:z.string().url().default("http://127.0.0.1:1150"),
  CLERK_AUTHORIZED_PARTIES:z.string().default(""), CLERK_JWT_KEY:z.string().optional(),
  CLERK_PLATFORM_ORGANIZATION_ID:z.string().default(""), CLERK_PLATFORM_ADMIN_PERMISSION:z.string().default(""),
  CLERK_PLAN_PRIORITY:z.string().default(""), CLERK_FEATURE_SLUGS:z.string().default(""), CLERK_AI_FEATURE_SLUG:z.string().default(""),
});
export type RuntimeConfig=z.infer<typeof schema>;
export function getRuntimeConfig(env:NodeJS.ProcessEnv=process.env):RuntimeConfig{return schema.parse(env);}
export function canUseBillableAI(config:RuntimeConfig):boolean{return config.MONTHLY_AI_BUDGET_CENTS>0;}
