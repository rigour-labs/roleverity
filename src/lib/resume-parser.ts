export interface ResumeEvidenceCandidate {
  kind: "achievement" | "role" | "skill" | "education" | "certification";
  title: string;
  detail: string;
  sourceLocation: string;
  confidence: number;
  organization?: string;
  roleTitle?: string;
}

type Section = "experience" | "skills" | "education" | "certifications" | "achievements" | "projects" | "other";
export type ResumeSourceLine = { id:string; text:string; page:number|null; line:number };

const sectionMatchers: Array<[Section,RegExp]> = [
  ["experience", /^(professional |work |employment )?(experience|history)$/i],
  ["skills", /^(technical |core |key )?(skills|technologies|competencies|expertise)$/i],
  ["education", /^(education|academic background|academics)$/i],
  ["certifications", /^(certifications?|licenses?( and certifications?)?)$/i],
  ["achievements", /^(achievements?|accomplishments?|awards?|highlights)$/i],
  ["projects", /^(selected |key |personal )?projects?$/i],
];

const rolePattern=/\b(engineer|manager|director|architect|developer|consultant|analyst|lead|head|officer|specialist|designer|scientist|administrator|founder|president|vice president|vp)\b/i;
const bulletPattern=/^[•●▪◦*\-–—]\s*/;

function cleanTitle(value:string){
  const text=value.replace(bulletPattern,"").replace(/\s+/g," ").trim();
  if(text.length<=120)return text;
  const boundary=text.slice(0,117).lastIndexOf(" ");
  return `${text.slice(0,boundary>60?boundary:117)}…`;
}

function sourceLabel(line:ResumeSourceLine){
  return line.page ? `Page ${line.page}, line ${line.line}` : `Line ${line.line}`;
}

export function getResumeSourceLines(text:string){
  const result:ResumeSourceLine[]=[];let page:number|null=null;let line=0;
  for(const raw of text.replace(/\r\n?/g,"\n").split("\n")){
    const pageMarker=raw.trim().match(/^\[Page (\d+)]$/i);
    if(pageMarker){page=Number(pageMarker[1]);line=0;continue;}
    const value=raw.replace(/\s+/g," ").trim();
    if(!value)continue;
    line+=1;result.push({id:`p${page??0}l${line}`,text:value,page,line});
  }
  return result;
}

function sectionFor(line:string):Section|null{
  const normalized=line.replace(/[:|]$/g,"").trim();
  return sectionMatchers.find(([,matcher])=>matcher.test(normalized))?.[0]??null;
}

export function parseResumeEvidence(text:string):ResumeEvidenceCandidate[]{
  const candidates:ResumeEvidenceCandidate[]=[];const seen=new Set<string>();let section:Section="other";
  const add=(line:ResumeSourceLine,kind:ResumeEvidenceCandidate["kind"],confidence:number)=>{
    const key=`${kind}:${line.text.toLowerCase()}`;if(seen.has(key)||line.text.length<3||candidates.length>=40)return;
    seen.add(key);candidates.push({kind,title:cleanTitle(line.text),detail:line.text,sourceLocation:sourceLabel(line),confidence});
  };

  const lines=getResumeSourceLines(text);
  for(const line of lines){
    const heading=sectionFor(line.text);if(heading){section=heading;continue;}
    const isBullet=bulletPattern.test(line.text);
    if(section==="skills"){add(line,"skill",95);continue;}
    if(section==="education"){add(line,"education",92);continue;}
    if(section==="certifications"){add(line,"certification",95);continue;}
    if(section==="achievements"||section==="projects"){add(line,"achievement",92);continue;}
    if(section==="experience"){
      if(isBullet){add(line,"achievement",96);continue;}
      if(rolePattern.test(line.text)){add(line,"role",88);continue;}
      continue;
    }
    if(isBullet&&line.text.length>=18)add(line,"achievement",70);
  }

  if(!candidates.length){
    for(const line of lines.filter(item=>item.text.length>=18&&item.text.length<=500).slice(0,20))add(line,"achievement",50);
  }
  return candidates;
}
