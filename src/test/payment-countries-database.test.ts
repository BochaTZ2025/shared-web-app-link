// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const USER = "00000000-0000-0000-0000-000000000001";
const WITHDRAWAL_MIGRATION =
  "supabase/migrations/20261125033303_01051694-49d2-457d-b7bc-f3937240caff.sql";
const SETTLEMENT_MIGRATION =
  "supabase/migrations/20261124043112_76020310-f807-4b97-8d06-85385c202506.sql";

async function withdrawalDatabase(country: "TZ" | "UG" | "KE" | "RW") {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TYPE public.tx_status AS ENUM('pending','successful','failed','reversed');
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${USER}'::uuid $$;
    CREATE TABLE profiles(id uuid,status text,country text DEFAULT 'TZ');
    INSERT INTO profiles VALUES('${USER}','active','${country}');
    CREATE TABLE agents(user_id uuid);
    CREATE TABLE site_settings(id int,payment_settings jsonb,country_limits jsonb,updated_at timestamptz);
    INSERT INTO site_settings VALUES(1,'{"min_withdrawal":2000,"sonicpesa_enabled":true,"abliner_enabled":true}','{"UG":{"enabled":true,"min_withdrawal":2000,"max_withdrawal":3000000}}',now());
    CREATE TABLE wallets(user_id uuid,balance numeric,updated_at timestamptz);
    INSERT INTO wallets VALUES('${USER}',20000000,now());
    CREATE TABLE transactions(id uuid DEFAULT gen_random_uuid(),user_id uuid,type text,amount numeric,status public.tx_status,reference text,provider text,phone text,balance_after numeric,note text);
    CREATE TABLE withdrawals(id uuid DEFAULT gen_random_uuid(),user_id uuid,transaction_id uuid,amount numeric,phone text,provider text,status text DEFAULT 'pending',note text,payout_reference text,reviewed_at timestamptz,created_at timestamptz DEFAULT now());`);
  await db.exec(readFileSync(WITHDRAWAL_MIGRATION, "utf8"));
  return db;
}

describe("country-specific withdrawal enforcement", () => {
  it("creates an Uganda withdrawal only through Abliner and stores the normalized Ugandan phone", async () => {
    const db = await withdrawalDatabase("UG");
    try {
      await db.query("SELECT request_withdrawal(5000,'+256772345678','ABLINER')");
      expect((await db.query("SELECT provider,phone,amount,status FROM withdrawals")).rows).toEqual(
        [{ provider: "ABLINER", phone: "256772345678", amount: "5000", status: "pending" }],
      );
      expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([
        { balance: "19995000" },
      ]);
    } finally {
      await db.close();
    }
  });

  it.each([
    { network: "Airtel", phone: "0661234567", normalized: "255661234567" },
    { network: "Yas", phone: "0701234567", normalized: "255701234567" },
    { network: "Halotel", phone: "0621234567", normalized: "255621234567" },
  ])(
    "creates a Tanzania $network withdrawal through Abliner in TZS",
    async ({ phone, normalized }) => {
      const db = await withdrawalDatabase("TZ");
      try {
        await db.query("SELECT request_withdrawal(5000,$1,'ABLINER')", [phone]);
        expect(
          (await db.query("SELECT provider,phone,amount,status FROM withdrawals")).rows,
        ).toEqual([{ provider: "ABLINER", phone: normalized, amount: "5000", status: "pending" }]);
        expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([
          { balance: "19995000" },
        ]);
      } finally {
        await db.close();
      }
    },
  );

  it("keeps Tanzania Vodacom withdrawals on SonicPesa", async () => {
    const db = await withdrawalDatabase("TZ");
    try {
      await db.query("SELECT request_withdrawal(5000,'0751234567','M-Pesa')");
      expect((await db.query("SELECT provider,phone FROM withdrawals")).rows).toEqual([
        { provider: "M-Pesa", phone: "255751234567" },
      ]);
    } finally {
      await db.close();
    }
  });

  it.each([
    { phone: "0751234567", provider: "ABLINER", message: "SonicPesa" },
    { phone: "0661234567", provider: "M-Pesa", message: "Abliner" },
  ])(
    "rejects a mismatched gateway for $phone without reducing the wallet",
    async ({ phone, provider, message }) => {
      const db = await withdrawalDatabase("TZ");
      try {
        await expect(
          db.query("SELECT request_withdrawal(5000,$1,$2)", [phone, provider]),
        ).rejects.toThrow(message);
        expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([
          { balance: "20000000" },
        ]);
        expect((await db.query("SELECT count(*)::int AS count FROM withdrawals")).rows).toEqual([
          { count: 0 },
        ]);
      } finally {
        await db.close();
      }
    },
  );

  it.each(["KE", "RW"] as const)(
    "rejects new %s withdrawals without reducing the wallet",
    async (country) => {
      const db = await withdrawalDatabase(country);
      try {
        await expect(
          db.query("SELECT request_withdrawal(5000,'0725123456','M-Pesa')"),
        ).rejects.toThrow("Tanzania na Uganda tu");
        expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([
          { balance: "20000000" },
        ]);
      } finally {
        await db.close();
      }
    },
  );
});

async function settlementDatabase(country: "TZ" | "UG") {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE TABLE profiles(id uuid,country text);
    INSERT INTO profiles VALUES('${USER}','${country}');
    CREATE TABLE transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,status text,amount numeric,reference text,provider text,balance_after numeric,updated_at timestamptz);
    CREATE TABLE wallets(user_id uuid PRIMARY KEY,balance numeric,updated_at timestamptz);
    INSERT INTO wallets VALUES('${USER}',1000,now());
    CREATE TABLE payment_records(id uuid DEFAULT gen_random_uuid(),transaction_id uuid,provider text,provider_ref text UNIQUE,payload jsonb,verified boolean);`);
  const sql = readFileSync(SETTLEMENT_MIGRATION, "utf8");
  const start = sql.indexOf("CREATE OR REPLACE FUNCTION public.abliner_settle_deposit");
  const end = sql.indexOf("CREATE OR REPLACE FUNCTION public.handle_new_user", start);
  await db.exec(sql.slice(start, end));
  return db;
}

describe("verified Abliner settlement", () => {
  it("credits the exact Uganda UGX amount once and rejects a mismatched currency without changing funds", async () => {
    const db = await settlementDatabase("UG");
    try {
      await db.exec(
        `INSERT INTO transactions(user_id,type,status,amount,reference,provider) VALUES('${USER}','deposit','pending',5000,'SWD-UG','ABLINER');`,
      );
      const settle = () =>
        db.query<{ result: string }>(
          'SELECT abliner_settle_deposit(\'SWD-UG\',true,\'abliner-ug-1\',\'{"data":{"amount":5000,"currency":"UGX"}}\') result',
        );
      expect((await settle()).rows[0]?.result).toBe("credited");
      expect((await settle()).rows[0]?.result).toBe("already_successful");
      expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "6000" }]);
      await db.exec(
        `INSERT INTO transactions(user_id,type,status,amount,reference,provider) VALUES('${USER}','deposit','pending',7000,'SWD-BAD','ABLINER');`,
      );
      await expect(
        db.query(
          'SELECT abliner_settle_deposit(\'SWD-BAD\',true,\'abliner-bad\',\'{"data":{"amount":7000,"currency":"TZS"}}\')',
        ),
      ).rejects.toThrow("currency mismatch");
      expect(
        (await db.query("SELECT status FROM transactions WHERE reference='SWD-BAD'")).rows,
      ).toEqual([{ status: "pending" }]);
      expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "6000" }]);
    } finally {
      await db.close();
    }
  });

  it("credits the exact Tanzania TZS amount once for an Abliner deposit", async () => {
    const db = await settlementDatabase("TZ");
    try {
      await db.exec(
        `INSERT INTO transactions(user_id,type,status,amount,reference,provider) VALUES('${USER}','deposit','pending',12000,'SWD-TZ','ABLINER');`,
      );
      const settle = () =>
        db.query<{ result: string }>(
          'SELECT abliner_settle_deposit(\'SWD-TZ\',true,\'abliner-tz-1\',\'{"data":{"amount":12000,"currency":"TZS"}}\') result',
        );
      expect((await settle()).rows[0]?.result).toBe("credited");
      expect((await settle()).rows[0]?.result).toBe("already_successful");
      expect((await db.query("SELECT balance FROM wallets")).rows).toEqual([{ balance: "13000" }]);
    } finally {
      await db.close();
    }
  });
});
