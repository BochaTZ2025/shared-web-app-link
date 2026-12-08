// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("credits a verified Vodacom deposit and its first-deposit 5% commission exactly once", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE TABLE transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,status text,amount numeric,created_at timestamptz DEFAULT now(),updated_at timestamptz,gateway_order_id text,provider text,balance_after numeric);
      CREATE TABLE wallets(user_id uuid PRIMARY KEY,balance numeric,updated_at timestamptz);
      CREATE TABLE payment_records(id uuid DEFAULT gen_random_uuid(),transaction_id uuid,provider text,provider_ref text UNIQUE,payload jsonb,verified boolean);
      CREATE TABLE agents(user_id uuid PRIMARY KEY,status text,commission_pct numeric);
      CREATE TABLE referral_attributions(user_id uuid PRIMARY KEY,agent_id uuid);
      CREATE TABLE agent_commissions(id uuid DEFAULT gen_random_uuid(),agent_id uuid,user_id uuid,transaction_id uuid UNIQUE,deposit_amount numeric,commission_pct numeric,amount numeric,status text DEFAULT 'pending',note text,created_at timestamptz DEFAULT now());
      INSERT INTO wallets VALUES('00000000-0000-0000-0000-000000000002',0,now());
      INSERT INTO agents VALUES('00000000-0000-0000-0000-000000000001','active',5);
      INSERT INTO referral_attributions VALUES('00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001');
    `);
    await db.exec(
      readFileSync("drizzle/migrations/0008_agent_first_successful_deposit_only.sql", "utf8"),
    );
    const sql = readFileSync("drizzle/migrations/0002_sportwin_wallet_bonus_aviator.sql", "utf8");
    const start = sql.indexOf("create or replace function public.sonicpesa_settle_deposit");
    const end = sql.indexOf("create or replace function public.sonicpesa_begin_payout", start);
    await db.exec(sql.slice(start, end));
    await db.exec(`CREATE TRIGGER deposit_commission AFTER UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION trg_deposit_commission();
      INSERT INTO transactions(user_id,type,status,amount,gateway_order_id,provider) VALUES('00000000-0000-0000-0000-000000000002','deposit','pending',35000,'sp_first','SONICPESA');`);
    const settle = () =>
      db.query<{ result: string }>(
        "SELECT sonicpesa_settle_deposit('sp_first',35000,'TZS','provider_first','{}') result",
      );
    expect((await settle()).rows[0]?.result).toBe("credited");
    expect((await settle()).rows[0]?.result).toBe("already_successful");
    expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "35000" }]);
    expect((await db.query("SELECT amount FROM agent_commissions")).rows).toEqual([
      { amount: "1750.00" },
    ]);
    expect((await db.query("SELECT verified FROM payment_records")).rows).toEqual([
      { verified: true },
    ]);
    await db.exec(
      `INSERT INTO transactions(user_id,type,status,amount,gateway_order_id,provider) VALUES('00000000-0000-0000-0000-000000000002','deposit','pending',35000,'sp_second','SONICPESA');`,
    );
    await db.query(
      "SELECT sonicpesa_settle_deposit('sp_second',35000,'TZS','provider_second','{}')",
    );
    expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "70000" }]);
    expect((await db.query("SELECT amount FROM agent_commissions")).rows).toEqual([
      { amount: "1750.00" },
    ]);
  } finally {
    await db.close();
  }
});
