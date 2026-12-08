// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const USER = "00000000-0000-0000-0000-000000000001";

async function database(agent: boolean) {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${USER}'::uuid $$;
    CREATE TYPE public.tx_status AS ENUM('pending','successful','failed','reversed');
    CREATE TABLE profiles(id uuid,status text,country text DEFAULT 'TZ');
    INSERT INTO profiles VALUES('${USER}','active','TZ');
    CREATE TABLE agents(user_id uuid);
    ${agent ? `INSERT INTO agents VALUES('${USER}');` : ""}
    CREATE TABLE site_settings(id int,payment_settings jsonb,country_limits jsonb,updated_at timestamptz);
    INSERT INTO site_settings VALUES(1,'{"min_withdrawal":2000}','{}',now());
    CREATE TABLE wallets(user_id uuid,balance numeric,updated_at timestamptz);
    INSERT INTO wallets VALUES('${USER}',20000000,now());
    CREATE TABLE transactions(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,amount numeric,status public.tx_status,reference text,provider text,phone text,balance_after numeric,note text);
    CREATE TABLE withdrawals(id uuid DEFAULT gen_random_uuid(),user_id uuid,transaction_id uuid,amount numeric,phone text,provider text,status text DEFAULT 'pending',note text,payout_reference text,reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz DEFAULT now());`);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261125033303_01051694-49d2-457d-b7bc-f3937240caff.sql",
      "utf8",
    ),
  );
  return db;
}

const withdraw = (db: PGlite, amount: number) =>
  db.query(`SELECT request_withdrawal($1,'0725123456','M-Pesa')`, [amount]);

it("a new agent withdrawal is immediately successful without an admin action", async () => {
  const db = await database(true);
  try {
    await withdraw(db, 2000);
    expect(
      (await db.query("SELECT status,note,payout_reference,reviewed_by FROM withdrawals")).rows,
    ).toEqual([
      {
        status: "successful",
        note: "Withdraw successful",
        payout_reference: expect.stringMatching(/^SWW-/),
        reviewed_by: null,
      },
    ]);
    expect(
      (await db.query("SELECT status,amount,balance_after,note FROM transactions")).rows,
    ).toEqual([
      {
        status: "successful",
        amount: "-2000",
        balance_after: "19998000",
        note: "Withdraw successful",
      },
    ]);
    expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "19998000" }]);
    expect(
      (await db.query("SELECT reviewed_at IS NOT NULL AS stamped FROM withdrawals")).rows,
    ).toEqual([{ stamped: true }]);
  } finally {
    await db.close();
  }
});

it("an ordinary customer withdrawal still waits for review", async () => {
  const db = await database(false);
  try {
    await withdraw(db, 2000);
    expect((await db.query("SELECT status,note,payout_reference FROM withdrawals")).rows).toEqual([
      { status: "pending", note: null, payout_reference: null },
    ]);
    expect((await db.query("SELECT status,note FROM transactions")).rows).toEqual([
      { status: "pending", note: "Withdrawal request" },
    ]);
    await expect(withdraw(db, 2000)).rejects.toThrow("Una malipo ya kutoa yanayoshughulikiwa");
  } finally {
    await db.close();
  }
});

it("instant agent success still counts toward the TZS 15,000,000 Tanzania daily maximum", async () => {
  const db = await database(true);
  try {
    await withdraw(db, 15000000);
    await expect(withdraw(db, 2000)).rejects.toThrow("Kikomo cha siku TZS 15,000,000");
    expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "5000000" }]);
    expect(
      (await db.query("SELECT count(*)::int AS count FROM withdrawals WHERE status='successful'"))
        .rows,
    ).toEqual([{ count: 1 }]);
  } finally {
    await db.close();
  }
});
