import { NextResponse } from "next/server";
import { retryFailedDiscoveryJobs } from "@/lib/repository";

export async function POST(){try{return NextResponse.json(await retryFailedDiscoveryJobs());}catch(error){const message=error instanceof Error?error.message:"Discovery retry failed.";return NextResponse.json({error:message},{status:message.includes("admin")?403:400});}}
