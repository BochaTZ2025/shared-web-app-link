// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("allows exactly TZS 15,000,000 per Tanzania day, rejects excess and preserves funds on refusal", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TYPE public.tx_status AS ENUM('pending','successful','failed','reversed'); CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$; CREATE TABLE profiles(id uuid,status text,country text DEFAULT 'TZ'); INSERT INTO profiles VALUES(auth.uid(),'active','TZ'); CREATE TABLE agents(user_id uuid); CREATE TABLE site_settings(id int,payment_settings jsonb,country_limits jsonb,updated_at timestamptz); INSERT INTO site_settings VALUES(1,'{"min_withdrawal":2000}','{}',now()); CREATE TABLE wallets(user_id uuid,balance numeric,updated_at timestamptz); INSERT INTO wallets VALUES(auth.uid(),20000000,now()); CREATE TABLE transactions(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,amount numeric,status public.tx_status,reference text,provider text,phone text,balance_after numeric,note text); CREATE TABLE withdrawals(id uuid DEFAULT gen_random_uuid(),user_id uuid,transaction_id uuid,amount numeric,phone text,provider text,status text DEFAULT 'pending',note text,payout_reference text,reviewed_at timestamptz,created_at timestamptz DEFAULT now());`,
    );
    await db.exec(
      readFileSync(
        "supabase/migrations/20261125033303_01051694-49d2-457d-b7bc-f3937240caff.sql",
        "utf8",
      ),
    );
    const withdraw = (n: number) =>
      db.query(`SELECT request_withdrawal($1,'0725123456','M-Pesa')`, [n]);
    await expect(withdraw(15000001)).rejects.toThrow("15,000,000");
    await withdraw(15000000);
    await db.exec(`UPDATE withdrawals SET status='successful'`);
    await expect(withdraw(2000)).rejects.toThrow("Kikomo");
    expect((await db.query(`SELECT balance FROM wallets`)).rows).toEqual([{ balance: "5000000" }]);
    await db.exec(
      `UPDATE withdrawals SET created_at=(date_trunc('day',now() AT TIME ZONE 'Africa/Dar_es_Salaam') AT TIME ZONE 'Africa/Dar_es_Salaam')-interval '1 second'`,
    );
    await withdraw(2000);
    expect((await db.query(`SELECT balance FROM wallets`)).rows).toEqual([{ balance: "4998000" }]);
  } finally {
    await db.close();
  }
});
