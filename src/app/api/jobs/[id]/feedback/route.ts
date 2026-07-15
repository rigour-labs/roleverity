import {NextResponse} from "next/server";
import {z} from "zod";
import {currentAccount,recordJobFeedback} from "@/lib/repository";
const schema=z.object({signal:z.enum(["relevant","not_relevant"]),reason:z.string().trim().max(500).optional()});
export async function POST(request:Request,context:RouteContext<"/api/jobs/[id]/feedback">){try{if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});const {id}=await context.params;const input=schema.parse(await request.json());return NextResponse.json(await recordJobFeedback(id,input.signal,input.reason));}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Feedback was not saved."},{status:error instanceof z.ZodError?400:500});}}
