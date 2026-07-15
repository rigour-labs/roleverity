import { createHash } from "node:crypto";
import { canUseBillableAI, getRuntimeConfig, type RuntimeConfig } from "@/lib/config";
import { CapacityError } from "./errors";

export type AITask =
  | "resume_extraction"
  | "career_evidence"
  | "job_normalization"
  | "match_explanation"
  | "application_material"
  | "interview_preparation"
  | "campaign_planning";

export interface AIRequest {
  task: AITask;
  prompt: string;
  system?: string;
  json?: boolean;
}

export interface AIResult {
  content: string;
  provider: "ollama" | "cloudflare" | "openai";
  model: string;
  cached: boolean;
}

export interface AIProvider {
  readonly name: AIResult["provider"];
  generate(request: AIRequest): Promise<AIResult>;
  embed(texts: string[]): Promise<number[][]>;
}

export interface CloudflareAIBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export function aiCacheKey(request: AIRequest, provider: string, model: string) {
  return createHash("sha256")
    .update(JSON.stringify({ request, provider, model }))
    .digest("hex");
}

export class OllamaAIProvider implements AIProvider {
  readonly name = "ollama" as const;

  constructor(private readonly config: RuntimeConfig) {}

  async generate(request: AIRequest): Promise<AIResult> {
    let response: Response;
    try {
      response = await fetch(`${this.config.OLLAMA_BASE_URL}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: this.config.OLLAMA_MODEL,
          stream: false,
          format: request.json ? "json" : undefined,
          messages: [
            ...(request.system ? [{ role: "system", content: request.system }] : []),
            { role: "user", content: request.prompt },
          ],
        }),
        signal: AbortSignal.timeout(120_000),
      });
    } catch {
      throw new CapacityError(
        "provider_unavailable",
        "Local AI is offline. Start Ollama, then retry this action.",
      );
    }

    if (!response.ok) {
      throw new CapacityError(
        "provider_unavailable",
        `Ollama returned ${response.status}. Check that model ${this.config.OLLAMA_MODEL} is installed.`,
      );
    }

    const payload = (await response.json()) as { message?: { content?: string } };
    const content = payload.message?.content?.trim();
    if (!content) throw new Error("Ollama returned an empty response.");
    return { content, provider: this.name, model: this.config.OLLAMA_MODEL, cached: false };
  }

  async embed(texts: string[]): Promise<number[][]> {
    const response = await fetch(`${this.config.OLLAMA_BASE_URL}/api/embed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: "all-minilm", input: texts }),
      signal: AbortSignal.timeout(120_000),
    }).catch(() => null);
    if (!response?.ok) {
      throw new CapacityError("provider_unavailable", "Local embedding model is unavailable.");
    }
    const payload = (await response.json()) as { embeddings?: number[][] };
    if (!payload.embeddings) throw new Error("Ollama returned no embeddings.");
    return payload.embeddings;
  }
}

export class CloudflareAIProvider implements AIProvider {
  readonly name = "cloudflare" as const;
  private readonly generationModel = "@cf/meta/llama-3.1-8b-instruct-fp8-fast";
  private readonly embeddingModel = "@cf/baai/bge-small-en-v1.5";

  constructor(private readonly binding: CloudflareAIBinding) {}

  async generate(request: AIRequest): Promise<AIResult> {
    const result = (await this.binding.run(this.generationModel, {
      messages: [
        ...(request.system ? [{ role: "system", content: request.system }] : []),
        { role: "user", content: request.prompt },
      ],
      response_format: request.json ? { type: "json_object" } : undefined,
    })) as { response?: string };
    if (!result.response) throw new Error("Workers AI returned an empty response.");
    return { content: result.response, provider: this.name, model: this.generationModel, cached: false };
  }

  async embed(texts: string[]): Promise<number[][]> {
    const result = (await this.binding.run(this.embeddingModel, { text: texts })) as {
      data?: number[][];
    };
    if (!result.data) throw new Error("Workers AI returned no embeddings.");
    return result.data;
  }
}

export class OpenAIProvider implements AIProvider {
  readonly name = "openai" as const;

  constructor(private readonly config: RuntimeConfig) {
    if (!canUseBillableAI(config)) {
      throw new CapacityError(
        "monthly_budget",
        "OpenAI is disabled because the monthly AI budget is $0.",
      );
    }
    if (!config.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is required.");
  }

  async generate(request: AIRequest): Promise<AIResult> {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.config.OPENAI_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: this.config.OPENAI_MODEL,
        instructions: request.system,
        input: request.prompt,
        text: request.json ? { format: { type: "json_object" } } : undefined,
      }),
    });
    if (!response.ok) throw new Error(`OpenAI returned ${response.status}.`);
    const payload = (await response.json()) as { output_text?: string };
    if (!payload.output_text) throw new Error("OpenAI returned an empty response.");
    return { content: payload.output_text, provider: this.name, model: this.config.OPENAI_MODEL, cached: false };
  }

  async embed(texts: string[]): Promise<number[][]> {
    const response = await fetch("https://api.openai.com/v1/embeddings", {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.config.OPENAI_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ model: "text-embedding-3-small", input: texts, dimensions: 384 }),
    });
    if (!response.ok) throw new Error(`OpenAI embeddings returned ${response.status}.`);
    const payload = (await response.json()) as { data: Array<{ embedding: number[] }> };
    return payload.data.map((item) => item.embedding);
  }
}

export function createAIProvider(options?: {
  config?: RuntimeConfig;
  cloudflareBinding?: CloudflareAIBinding;
}): AIProvider {
  const config = options?.config ?? getRuntimeConfig();
  if (config.AI_PROVIDER === "ollama") return new OllamaAIProvider(config);
  if (config.AI_PROVIDER === "openai") return new OpenAIProvider(config);
  if (!options?.cloudflareBinding) {
    throw new CapacityError("provider_unavailable", "Workers AI binding is not configured.");
  }
  return new CloudflareAIProvider(options.cloudflareBinding);
}
