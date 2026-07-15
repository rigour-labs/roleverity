import { NextResponse } from "next/server";
import { z } from "zod";
import { currentAccount, getActiveCampaign, saveCampaign } from "@/lib/repository";

export async function GET(){
  if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});
  return NextResponse.json({campaign:await getActiveCampaign()});
}

export async function PUT(request:Request){
  try{
    if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});
    return NextResponse.json({campaign:await saveCampaign(await request.json())});
  }catch(error){
    if(error instanceof z.ZodError)return NextResponse.json({error:"Review the highlighted campaign fields.",issues:error.issues},{status:400});
    console.error("campaign.save.failed",error); return NextResponse.json({error:"The campaign was not saved. Existing settings are unchanged."},{status:500});
  }
}
