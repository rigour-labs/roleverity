import { describe, expect, it } from "vitest";
import { extractPublishedContact } from "./contact-intelligence";

describe("published contact extraction",()=>{
  it("returns an address copied from public job text",()=>expect(extractPublishedContact("Questions? Contact Maya Singh at maya@example.com.")?.email).toBe("maya@example.com"));
  it("does not invent an address when none is published",()=>expect(extractPublishedContact("Contact our recruiting team with questions.")).toBeNull());
});
