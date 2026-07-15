// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FilesystemDocumentStore, NoDocumentStore } from "./documents";

let root = "";
afterEach(async () => { if (root) await rm(root, { recursive:true, force:true }); });

describe("document stores", () => {
  it("stores local files privately and reads them back", async () => {
    root = await mkdtemp(path.join(tmpdir(), "career-agent-"));
    const store = new FilesystemDocumentStore(root);
    await store.put("generated/resume.txt", new TextEncoder().encode("verified evidence"));
    expect(new TextDecoder().decode(await store.get("generated/resume.txt") ?? undefined)).toBe("verified evidence");
  });

  it("rejects path traversal", async () => {
    root = await mkdtemp(path.join(tmpdir(), "career-agent-"));
    await expect(new FilesystemDocumentStore(root).put("../escape", new Uint8Array())).rejects.toThrow("Invalid document key");
  });

  it("does not persist cloud beta files", async () => {
    await expect(new NoDocumentStore().put("resume", new Uint8Array())).rejects.toThrow("disabled");
  });
});
