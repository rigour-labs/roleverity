import { NextResponse } from "next/server";
import { z } from "zod";
import { reportOpportunity, requestOpportunityRecheck } from "@/lib/repository";

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{const {id}=await params;const body=await request.json().catch(()=>({action:"recheck"}));if(body.action==="recheck")return NextResponse.json(await requestOpportunityRecheck(id),{status:202});return NextResponse.json(await reportOpportunity(id,body),{status:201});}catch(error){const status=error instanceof z.ZodError?400:error instanceof Error&&/not found/i.test(error.message)?404:500;return NextResponse.json({error:error instanceof z.ZodError?"Choose a valid report reason.":error instanceof Error?error.message:"The trust request could not be saved."},{status});}}
