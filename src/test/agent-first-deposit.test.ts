// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

const migration = readFileSync(
  "drizzle/migrations/0008_agent_first_successful_deposit_only.sql",
  "utf8",
);
const agent = "00000000-0000-0000-0000-000000000001";
const user = "00000000-0000-0000-0000-000000000002";
const databases: PGlite[] = [];

async function setup(historical = false) {
  const db = new PGlite();
  databases.push(db);
  await db.exec(`
    CREATE TABLE public.transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, type text, status text, amount numeric, created_at timestamptz DEFAULT now());
    CREATE TABLE public.agents(user_id uuid PRIMARY KEY, status text, commission_pct numeric);
    CREATE TABLE public.referral_attributions(user_id uuid PRIMARY KEY, agent_id uuid);
    CREATE TABLE public.agent_commissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agent_id uuid, user_id uuid, transaction_id uuid UNIQUE REFERENCES public.transactions(id), deposit_amount numeric, commission_pct numeric, amount numeric, status text DEFAULT 'pending', note text, created_at timestamptz DEFAULT now());
    INSERT INTO public.agents VALUES('${agent}', 'active', 5);
    INSERT INTO public.referral_attributions VALUES('${user}', '${agent}');
  `);
  if (historical) await deposit(db, "successful");
  await db.exec(migration);
  await db.exec(`
    CREATE TRIGGER commission_on_insert AFTER INSERT ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.trg_deposit_commission();
    CREATE TRIGGER trg_deposit_commission AFTER UPDATE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.trg_deposit_commission();
  `);
  return db;
}

async function deposit(db: PGlite, status: string, amount = 35000) {
  const result = await db.query<{ id: string }>(
    "INSERT INTO public.transactions(user_id,type,status,amount) VALUES($1,'deposit',$2,$3) RETURNING id",
    [user, status, amount],
  );
  const row = result.rows[0];
  if (!row) throw new Error("Deposit insert returned no row");
  return row.id;
}

async function commissions(db: PGlite) {
  return (
    await db.query<{ amount: string; transaction_id: string; status: string }>(
      "SELECT amount,transaction_id,status FROM public.agent_commissions",
    )
  ).rows;
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.close()));
});

describe("actual database first-deposit commission trigger", () => {
  it("awards TSh 1,750 for the first TSh 35,000 successful deposit and nothing for subsequent deposits", async () => {
    const db = await setup();
    const first = await deposit(db, "successful");
    await deposit(db, "successful", 70000);
    expect(await commissions(db)).toEqual([
      { amount: "1750.00", transaction_id: first, status: "pending" },
    ]);
  });

  it("ignores pending and failed deposits until a deposit first succeeds", async () => {
    const db = await setup();
    await deposit(db, "failed");
    const pending = await deposit(db, "pending");
    expect(await commissions(db)).toHaveLength(0);
    await db.query("UPDATE public.transactions SET status='successful' WHERE id=$1", [pending]);
    expect(await commissions(db)).toEqual([
      { amount: "1750.00", transaction_id: pending, status: "pending" },
    ]);
  });

  it("does not award twice when the same success notification is repeated", async () => {
    const db = await setup();
    const first = await deposit(db, "successful");
    await db.query("UPDATE public.transactions SET status='successful' WHERE id=$1", [first]);
    expect(await commissions(db)).toHaveLength(1);
  });

  it("does not reset first-deposit eligibility after a reversal", async () => {
    const db = await setup();
    const first = await deposit(db, "successful");
    await db.query("UPDATE public.transactions SET status='reversed' WHERE id=$1", [first]);
    await deposit(db, "successful");
    expect(await commissions(db)).toEqual([
      { amount: "1750.00", transaction_id: first, status: "rejected" },
    ]);
  });

  it("does not pay for an existing depositor's next deposit after deployment", async () => {
    const db = await setup(true);
    await deposit(db, "successful");
    expect(await commissions(db)).toHaveLength(0);
    const marker = await db.query<{ first_successful_deposit_id: string | null }>(
      "SELECT first_successful_deposit_id FROM public.referral_attributions",
    );
    expect(marker.rows).toHaveLength(1);
    expect(marker.rows[0]?.first_successful_deposit_id).toEqual(expect.any(String));
  });

  it("consumes the first deposit even if the agent is suspended", async () => {
    const db = await setup();
    await db.exec("UPDATE public.agents SET status='suspended'");
    await deposit(db, "successful");
    await db.exec("UPDATE public.agents SET status='active'");
    await deposit(db, "successful");
    expect(await commissions(db)).toHaveLength(0);
  });
});
