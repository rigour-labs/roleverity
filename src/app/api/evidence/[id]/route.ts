import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount, reviewCareerEvidence } from "@/lib/repository";

const inputSchema=z.object({status:z.enum(["verified","rejected"])});
export async function PATCH(request:Request,context:RouteContext<"/api/evidence/[id]">){
  try{
    if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});
    const {id}=await context.params; const {status}=inputSchema.parse(await request.json()); const evidence=await reviewCareerEvidence(id,status);
    if(!evidence)return NextResponse.json({error:"Evidence not found."},{status:404});
    return NextResponse.json({evidence});
  }catch(error){
    if(error instanceof z.ZodError)return NextResponse.json({error:"Choose verified or rejected."},{status:400});
    console.error("evidence.review.failed",error); return NextResponse.json({error:"The review decision was not saved."},{status:500});
  }
}
