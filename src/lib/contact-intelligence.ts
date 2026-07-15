export interface PublishedContact { email:string; name:string; role:string; }

export function extractPublishedContact(text:string):PublishedContact|null {
  const email = text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i)?.[0];
  if (!email) return null;
  const escaped=email.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const nearby=text.match(new RegExp(`([^\\n.!?]{0,90})${escaped}`,"i"))?.[1]?.trim() ?? "";
  const named=nearby.match(/(?:contact|email|reach out to|questions? to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/i)?.[1];
  return { email, name:named ?? "Hiring contact", role:"Published hiring contact" };
}
