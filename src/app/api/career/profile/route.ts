import { NextResponse } from "next/server";
import { z } from "zod";
import { confirmCareerProfile, currentAccount, updateCareerProfile } from "@/lib/repository";

export async function POST(){try{if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});return NextResponse.json(await confirmCareerProfile());}catch(error){console.error("career.confirm.failed",error);return NextResponse.json({error:"The profile was not confirmed."},{status:500});}}
export async function PATCH(request:Request){try{if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});return NextResponse.json({evidence:await updateCareerProfile(await request.json())});}catch(error){if(error instanceof z.ZodError)return NextResponse.json({error:"Review the profile fields.",issues:error.issues},{status:400});console.error("career.update.failed",error);return NextResponse.json({error:"The profile was not updated."},{status:500});}}
