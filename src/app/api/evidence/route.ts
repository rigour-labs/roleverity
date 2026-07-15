import { NextResponse } from "next/server";
import { z } from "zod";
import { addCareerEvidence, addCareerEvidenceBatch, currentAccount } from "@/lib/repository";

export async function POST(request:Request){
  try{
    if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});
    const input=await request.json();
    if(input&&typeof input==="object"&&"items" in input)return NextResponse.json({evidence:await addCareerEvidenceBatch(input)},{status:201});
    return NextResponse.json({evidence:await addCareerEvidence(input)},{status:201});
  }catch(error){
    if(error instanceof z.ZodError)return NextResponse.json({error:"The evidence candidate is incomplete.",issues:error.issues},{status:400});
    console.error("evidence.save.failed",error); return NextResponse.json({error:"Evidence was not saved."},{status:500});
  }
}
