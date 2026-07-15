import { NextResponse } from "next/server";
import { refreshUserMatches } from "@/lib/repository";

export async function POST() {
  try {
    const count = await refreshUserMatches();
    return NextResponse.json({ count });
  } catch (error) {
    return NextResponse.json({ error:error instanceof Error ? error.message : "Matches could not be refreshed." }, { status:400 });
  }
}
