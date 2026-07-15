import postgres from "postgres";
import { createClerkClient } from "@clerk/backend";

async function main() {
  const email = process.argv[2]; const confirmation = process.argv[3];
  if (!email || confirmation !== `--confirm=${email}`) throw new Error("Usage: npm run data:delete -- user@example.com --confirm=user@example.com");
  const sql = postgres(process.env.DATABASE_URL ?? "postgres://northstar:northstar@127.0.0.1:1151/northstar", { max: 1 });
  try {
    const [account] = await sql`select external_id from users where email=${email}`;
    if (!account) throw new Error(`No account exists for ${email}.`);
    if (!process.env.CLERK_SECRET_KEY) throw new Error("CLERK_SECRET_KEY is required to delete the Clerk identity.");
    await createClerkClient({secretKey:process.env.CLERK_SECRET_KEY}).users.deleteUser(String(account.external_id));
    await sql`delete from users where email=${email}`;
    console.log(`Deleted ${email} from Clerk and all cascaded private product data.`);
  } finally { await sql.end(); }
}
main().catch(error=>{ console.error(error instanceof Error ? error.message : error); process.exitCode=1; });
