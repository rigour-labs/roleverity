import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

async function main() {
 const email = process.argv[2];
 if (!email) throw new Error("Account email is required: make export EMAIL=you@example.com");
 const output = process.argv[3] ?? path.join("exports", `career-agent-${Date.now()}.json`);
 const sql = postgres(process.env.DATABASE_URL ?? "postgres://northstar:northstar@127.0.0.1:1151/northstar", { max: 1 });
 try {
  const [user] = await sql`select * from users where email = ${email}`;
  if (!user) throw new Error(`No account exists for ${email}.`);
  const payload = {
  format: "career-agent-profile-v2",
  exportedAt: new Date().toISOString(),
  user,
  profile: (await sql`select * from candidate_profiles where user_id = ${user.id}`)[0] ?? null,
  evidence: await sql`select * from career_evidence where user_id = ${user.id} order by created_at`,
  campaigns: await sql`select * from campaigns where user_id = ${user.id} order by created_at`,
  applications: await sql`select a.*, row_to_json(j) as job from applications a join jobs j on j.id = a.job_id where a.user_id = ${user.id}`,
  matches: await sql`select m.*, row_to_json(j) as job from matches m join jobs j on j.id=m.job_id where m.user_id=${user.id}`,
  contacts: await sql`select rc.* from recruiter_contacts rc where rc.user_id=${user.id}`,
  feedback: await sql`select * from user_feedback where user_id=${user.id} order by created_at`,
  outcomes: await sql`select * from campaign_outcomes where user_id=${user.id} order by occurred_at`,
  notifications: await sql`select * from notifications where user_id = ${user.id} order by created_at`,
  };
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(payload, null, 2), { mode: 0o600 });
  console.log(`Exported ${email} to ${output}. Original resume files were not included.`);
 } finally { await sql.end(); }
}
main().catch(error=>{ console.error(error instanceof Error ? error.message : error); process.exitCode=1; });
