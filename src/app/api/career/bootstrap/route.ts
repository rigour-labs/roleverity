import { NextResponse } from "next/server";
import { z } from "zod";
import { bootstrapCareerFromResume, currentAccount } from "@/lib/repository";

export async function POST(request:Request){try{if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});return NextResponse.json(await bootstrapCareerFromResume(await request.json()),{status:201});}catch(error){if(error instanceof z.ZodError)return NextResponse.json({error:"The resume profile could not be safely structured.",issues:error.issues},{status:400});console.error("career.bootstrap.failed",error);return NextResponse.json({error:"The career agent could not start. Your existing data is unchanged."},{status:500});}}
