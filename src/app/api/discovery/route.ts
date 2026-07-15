import { NextResponse } from "next/server";
import { enqueueCampaignDiscovery } from "@/lib/repository";
export async function POST(){try{return NextResponse.json({job:await enqueueCampaignDiscovery()},{status:202});}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Discovery was not queued."},{status:400});}}
