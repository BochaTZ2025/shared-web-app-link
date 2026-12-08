// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";

const sql = readFileSync(
  "supabase/migrations/20261111034637_cc31fef5-cc59-4c67-bdb4-33bebac2d31a.sql",
  "utf8",
);
const agent = "00000000-0000-0000-0000-000000000001";
const user = "00000000-0000-0000-0000-000000000002";
const databases: PGlite[] = [];
async function setup() {
  const db = new PGlite();
  databases.push(db);
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
    CREATE TABLE profiles(id uuid);
    CREATE TABLE transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,status text,amount numeric,provider text,created_at timestamptz,updated_at timestamptz);
    CREATE TABLE agents(user_id uuid PRIMARY KEY,promo_code text,commission_pct numeric,status text,created_by uuid,updated_at timestamptz);
    CREATE TABLE referral_attributions(user_id uuid PRIMARY KEY,agent_id uuid,first_successful_deposit_id uuid);
    CREATE TABLE agent_commissions(id uuid DEFAULT gen_random_uuid(),agent_id uuid,user_id uuid,transaction_id uuid UNIQUE,deposit_amount numeric,commission_pct numeric,amount numeric,status text DEFAULT 'pending',note text,created_at timestamptz DEFAULT now());
    CREATE TABLE payment_records(transaction_id uuid,provider text,verified boolean,created_at timestamptz);
    CREATE TABLE commission_audit_logs(actor_id uuid,action text,entity text,entity_id text,details jsonb);
    INSERT INTO agents VALUES('${agent}','AGENT20',25,'active',NULL,now());
    INSERT INTO referral_attributions VALUES('${user}','${agent}',gen_random_uuid());`);
  await db.exec(sql);
  await db.exec(
    `CREATE TRIGGER commission AFTER UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION trg_deposit_commission();`,
  );
  return db;
}
async function deposit(
  db: PGlite,
  at = "2026-11-11T00:00:00+03:00",
  verified = true,
  provider = "SONICPESA",
) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO transactions(user_id,type,status,amount,provider,created_at,updated_at) VALUES($1,'deposit','pending',35000,'SONICPESA',$2,$2) RETURNING id`,
    [user, at],
  );
  const id = rows[0]?.id;
  if (!id) throw new Error("Missing deposit");
  await db.query("INSERT INTO payment_records VALUES($1,$2,$3,$4)", [id, provider, verified, at]);
  await db.query("UPDATE transactions SET status='successful' WHERE id=$1", [id]);
  return id;
}
afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.close()));
});
describe("20% verified referred deposit policy", () => {
  it("uses Tanzania midnight November 11 as the effective boundary", async () => {
    const db = await setup();
    expect(
      (
        await db.query(
          "SELECT agent_deposit_rate('2026-11-10T20:59:59Z') old,agent_deposit_rate('2026-11-10T21:00:00Z') current",
        )
      ).rows,
    ).toEqual([{ old: null, current: "20" }]);
  });
  it("awards 7000 on each 35000 deposit even for a previously depositing referral", async () => {
    const db = await setup();
    await deposit(db);
    await deposit(db);
    expect((await db.query("SELECT amount,commission_pct FROM agent_commissions")).rows).toEqual([
      { amount: "7000.00", commission_pct: "20" },
      { amount: "7000.00", commission_pct: "20" },
    ]);
  });
  it("ignores unverified and mismatched provider evidence", async () => {
    const db = await setup();
    await deposit(db, undefined, false);
    await deposit(db, undefined, true, "ABLINER");
    expect((await db.query("SELECT amount FROM agent_commissions")).rows).toEqual([]);
  });
  it("never duplicates a commission after repeated or reversed callbacks", async () => {
    const db = await setup();
    const id = await deposit(db);
    await db.query("UPDATE transactions SET status='successful' WHERE id=$1", [id]);
    await db.query("UPDATE transactions SET status='reversed' WHERE id=$1", [id]);
    await db.query("UPDATE transactions SET status='successful' WHERE id=$1", [id]);
    expect((await db.query("SELECT amount,status FROM agent_commissions")).rows).toEqual([
      { amount: "7000.00", status: "rejected" },
    ]);
  });
  it("does not grant repeat commissions before today", async () => {
    const db = await setup();
    await deposit(db, "2026-11-10T23:59:59+03:00");
    expect((await db.query("SELECT amount FROM agent_commissions")).rows).toEqual([]);
  });
  it("sets existing agent rates to 20 and preserves old commission amounts", async () => {
    const db = await setup();
    await db.exec(
      `INSERT INTO agent_commissions(agent_id,user_id,transaction_id,amount,commission_pct,created_at) VALUES('${agent}','${user}',gen_random_uuid(),1750,5,'2026-11-10T12:00:00+03');`,
    );
    await db.exec(sql);
    expect((await db.query("SELECT commission_pct FROM agents")).rows).toEqual([
      { commission_pct: "20" },
    ]);
    expect((await db.query("SELECT amount,commission_pct FROM agent_commissions")).rows).toEqual([
      { amount: "1750", commission_pct: "5" },
    ]);
  });
});
