import { createHash } from "node:crypto";

export interface ExtractedRequirement {kind:"skill"|"experience"|"credential"|"authorization"|"location"|"other";requirement:string;required:boolean;sourceExcerpt:string;fingerprint:string;}

const injectionPattern=/(ignore (all|any|previous) instructions|system prompt|developer message|you are chatgpt|tool call|exfiltrat)/i;
const requirementPattern=/(required|must have|must be|minimum|at least|years? of|proficien|experience (?:with|in)|degree|certif|authori[sz]ed|eligible|location|based in)/i;
const preferredPattern=/(preferred|nice to have|bonus|ideally)/i;

function classify(text:string):ExtractedRequirement["kind"] {
  if(/authori[sz]|visa|sponsor|citizen/i.test(text))return "authorization";
  if(/degree|certif|license|qualification/i.test(text))return "credential";
  if(/location|remote|hybrid|on-site|based in/i.test(text))return "location";
  if(/years? of|experience/i.test(text))return "experience";
  if(/proficien|knowledge|skill|typescript|python|java|sql|cloud|kubernetes|react/i.test(text))return "skill";
  return "other";
}

export function extractAtomicRequirements(description:string,limit=40):ExtractedRequirement[] {
  const normalized=description.replace(/\r/g,"").replace(/<[^>]+>/g," ");
  const pieces=normalized.split(/\n+|(?<=[.!?])\s+(?=[A-Z])/).map(value=>value.replace(/^[-*•\d.)\s]+/,"").trim()).filter(value=>value.length>=12&&value.length<=500);
  const seen=new Set<string>();const results:ExtractedRequirement[]=[];
  for(const excerpt of pieces){
    if(injectionPattern.test(excerpt)||(!requirementPattern.test(excerpt)&&!preferredPattern.test(excerpt)))continue;
    const requirement=excerpt.replace(/\s+/g," ");const fingerprint=createHash("sha256").update(requirement.toLowerCase()).digest("hex");
    if(seen.has(fingerprint))continue;seen.add(fingerprint);results.push({kind:classify(requirement),requirement,required:!preferredPattern.test(requirement),sourceExcerpt:excerpt,fingerprint});if(results.length>=limit)break;
  }
  return results;
}

export function requirementEvidenceOverlap(requirement:string,evidence:string) {
  const ignored=new Set(["with","that","this","from","have","must","required","years","experience","knowledge","skills","will","your","minimum"]);
  const terms=new Set(requirement.toLowerCase().match(/[a-z0-9+#.]{3,}/g)?.filter(term=>!ignored.has(term))??[]);
  if(!terms.size)return 0;
  const evidenceTerms=new Set(evidence.toLowerCase().match(/[a-z0-9+#.]{3,}/g)??[]);
  return [...terms].filter(term=>evidenceTerms.has(term)).length/terms.size;
}
