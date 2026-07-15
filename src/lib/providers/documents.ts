import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { getRuntimeConfig } from "@/lib/config";

export interface DocumentStore {
  put(key: string, data: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

function safePath(root: string, key: string) {
  const resolvedRoot = path.resolve(root);
  const target = path.resolve(resolvedRoot, key);
  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error("Invalid document key.");
  }
  return target;
}

export class FilesystemDocumentStore implements DocumentStore {
  constructor(private readonly root: string) {}

  async put(key: string, data: Uint8Array) {
    const target = safePath(this.root, key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data, { mode: 0o600 });
  }

  async get(key: string) {
    try {
      return new Uint8Array(await readFile(safePath(this.root, key)));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string) {
    await rm(safePath(this.root, key), { force: true });
  }
}

export class NoDocumentStore implements DocumentStore {
  async put(key: string, data: Uint8Array) { void key; void data; throw new Error("Persistent document storage is disabled in cloud beta."); }
  async get(key: string) { void key; return null; }
  async delete(key: string) { void key; return; }
}

export function createDocumentStore(): DocumentStore {
  const config = getRuntimeConfig();
  if (config.DOCUMENT_STORE === "filesystem") {
    return new FilesystemDocumentStore(config.LOCAL_DATA_DIR);
  }
  if (config.DOCUMENT_STORE === "r2") {
    throw new Error("R2 requires an explicit runtime binding and is not enabled in zero-cost beta.");
  }
  return new NoDocumentStore();
}
