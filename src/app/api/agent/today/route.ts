import { NextResponse } from "next/server";
import { currentAccount, refreshTodayAction } from "@/lib/repository";

export const runtime="nodejs";

export async function POST(){
  try{
    if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});
    return NextResponse.json({action:await refreshTodayAction()});
  }catch(error){
    console.error("agent.today.failed",error); return NextResponse.json({error:"The career agent could not prioritize your workspace. Existing work is unchanged."},{status:500});
  }
}
