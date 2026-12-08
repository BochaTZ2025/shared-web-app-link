// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261117033604_5a02bb68-fd5a-4cb6-a205-71c4ad6c2622.sql",
  "utf8",
);
async function setup() {
  const db = new PGlite();
  await db.exec(`
    CREATE TABLE bets(id integer, stake numeric, payout numeric);
    INSERT INTO bets VALUES(1,35000,10000);
    CREATE TABLE transactions(id integer, type text, status text, amount numeric);
    INSERT INTO transactions VALUES(1,'deposit','successful',35000),(2,'deposit','pending',5000);
    CREATE TABLE wallets(balance numeric); INSERT INTO wallets VALUES(90000);
    CREATE TABLE agent_commissions(amount numeric); INSERT INTO agent_commissions VALUES(7000);
    CREATE TABLE admin_revenue_baseline(id integer PRIMARY KEY,baseline_stakes numeric,baseline_payouts numeric,started_at timestamptz);
    INSERT INTO admin_revenue_baseline VALUES(1,0,0,now());
    CREATE TABLE audit_logs(actor_id uuid,action text,entity text,entity_id text,details jsonb);
    CREATE FUNCTION admin_stats() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('total_deposits', (select coalesce(sum(amount),0) from public.transactions where type='deposit' and status='successful')); $$;
  `);
  await db.exec(migration);
  return db;
}
async function revenue(db: PGlite) {
  return (
    await db.query<{ value: string }>(
      `SELECT ((SELECT sum(stake)-sum(payout) FROM bets)-baseline_stakes+baseline_payouts)::text value FROM admin_revenue_baseline`,
    )
  ).rows[0]?.value;
}
it("starts admin revenue at 0 and counts later stakes and payouts without changing wallets or tickets", async () => {
  const db = await setup();
  try {
    expect(await revenue(db)).toBe("0");
    expect((await db.query("SELECT * FROM bets")).rows).toEqual([
      { id: 1, stake: "35000", payout: "10000" },
    ]);
    expect((await db.query("SELECT * FROM wallets")).rows).toEqual([{ balance: "90000" }]);
    expect((await db.query("SELECT * FROM agent_commissions")).rows).toEqual([{ amount: "7000" }]);
    await db.exec("INSERT INTO bets VALUES(2,5000,2000)");
    expect(await revenue(db)).toBe("3000");
    await db.exec(migration);
    expect(await revenue(db)).toBe("0");
  } finally {
    await db.close();
  }
});
it("starts successful deposit reporting at 0 while retaining history and counting pending deposits only when successful", async () => {
  const db = await setup();
  const deposits = async () =>
    (await db.query<{ value: string }>(`SELECT admin_stats()->>'total_deposits' value`)).rows[0]
      ?.value;
  try {
    expect(await deposits()).toBe("0");
    expect(
      (await db.query("SELECT id,type,status,amount FROM transactions ORDER BY id")).rows,
    ).toEqual([
      { id: 1, type: "deposit", status: "successful", amount: "35000" },
      { id: 2, type: "deposit", status: "pending", amount: "5000" },
    ]);
    await db.exec("UPDATE transactions SET status='successful' WHERE id=2");
    expect(await deposits()).toBe("5000");
    await db.exec(migration);
    expect(await deposits()).toBe("0");
    await db.exec(
      "INSERT INTO transactions(id,type,status,amount) VALUES(3,'deposit','successful',15000)",
    );
    expect(await deposits()).toBe("15000");
  } finally {
    await db.close();
  }
});
