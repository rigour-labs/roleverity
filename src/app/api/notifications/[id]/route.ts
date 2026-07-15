import { NextResponse } from "next/server";
import { currentAccount,markNotificationRead } from "@/lib/repository";
export async function PATCH(_request:Request,context:RouteContext<"/api/notifications/[id]">){if(!await currentAccount())return NextResponse.json({error:"Authentication required."},{status:401});const {id}=await context.params;const item=await markNotificationRead(id);return item?NextResponse.json({item}):NextResponse.json({error:"Notification not found."},{status:404});}
