import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount, decideAgentAction } from "@/lib/repository";

const inputSchema=z.object({decision:z.enum(["approved","rejected","deferred"]),reason:z.string().trim().max(500).optional()});

export async function PATCH(request:Request,context:RouteContext<"/api/agent/actions/[id]">){
  try{
    if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});
    const {id}=await context.params; const input=inputSchema.parse(await request.json()); const action=await decideAgentAction(id,input.decision,input.reason);
    if(!action)return NextResponse.json({error:"This action is no longer awaiting a decision."},{status:409});
    return NextResponse.json({action});
  }catch(error){
    if(error instanceof z.ZodError)return NextResponse.json({error:"Choose a valid action decision."},{status:400});
    console.error("agent.action.failed",error); return NextResponse.json({error:"The decision was not saved."},{status:500});
  }
}
