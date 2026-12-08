// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const ADMIN = "00000000-0000-0000-0000-000000000001";
const WITHDRAWAL = "00000000-0000-0000-0000-000000000002";
const TRANSACTION = "00000000-0000-0000-0000-000000000003";
const OTHER = "00000000-0000-0000-0000-000000000004";

async function database(agent = true) {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${ADMIN}'::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT 'service_role'::text $$;
    CREATE TABLE user_roles(user_id uuid, role text);
    CREATE FUNCTION has_role(uid uuid, wanted text) RETURNS boolean LANGUAGE sql AS $$ SELECT EXISTS(SELECT 1 FROM user_roles WHERE user_id=uid AND role=wanted) $$;
    CREATE TABLE agents(user_id uuid);
    CREATE TABLE wallets(user_id uuid,balance numeric,is_demo boolean DEFAULT false,updated_at timestamptz);
    CREATE TABLE withdrawals(id uuid PRIMARY KEY,user_id uuid,transaction_id uuid,amount numeric,status text,payout_reference text,last_error text,note text,reviewed_by uuid,reviewed_at timestamptz,updated_at timestamptz);
    CREATE TABLE transactions(id uuid,status text,note text,processed_by uuid,updated_at timestamptz);
    CREATE TABLE audit(action text);
    CREATE TABLE audit_logs(actor_id uuid,action text,entity text,entity_id text,details jsonb);
    CREATE FUNCTION log_audit(a text,b text,c text,d jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN
      INSERT INTO audit VALUES(a);
      INSERT INTO audit_logs VALUES(auth.uid(),a,b,c,d);
    END $$;
    INSERT INTO wallets VALUES('${ADMIN}',8000,false,now()),('${OTHER}',5000,false,now());
    INSERT INTO transactions VALUES('${TRANSACTION}','pending','Withdrawal request',NULL,now());
    INSERT INTO withdrawals(id,user_id,transaction_id,amount,status) VALUES('${WITHDRAWAL}','${ADMIN}','${TRANSACTION}',2000,'pending');
    ${agent ? `INSERT INTO agents VALUES('${ADMIN}');` : ""}`);
  for (const file of [
    "20261119033343_56f2ee91-9ad3-44f6-a21f-4a021fb79001.sql",
    "20261119033650_ed7da0f4-feb6-4889-82e4-9c89f495cb5d.sql",
    "20261119033712_4095fc8e-128e-4815-b7bb-cda451edbc35.sql",
    "20261121034250_0717ffa8-402c-4d77-a98b-45ba46f65486.sql",
  ])
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  return db;
}

const approve = (db: PGlite) =>
  db.query<{ admin_withdrawal_action: { status: string; agent: boolean } }>(
    `SELECT admin_withdrawal_action('${WITHDRAWAL}','approve')`,
  );

it("every admin-approved agent withdrawal is immediately successful without demo wording or another wallet debit", async () => {
  const db = await database();
  try {
    await expect(approve(db)).rejects.toThrow("Not authorized");
    await db.exec(`INSERT INTO user_roles VALUES('${ADMIN}','admin')`);
    const result = await approve(db);
    expect(result.rows[0]?.admin_withdrawal_action).toMatchObject({
      status: "successful",
      agent: true,
    });
    expect(
      (await db.query("SELECT status,note,reviewed_by FROM withdrawals")).rows[0],
    ).toMatchObject({
      status: "successful",
      note: "Withdraw successful — approved by admin",
      reviewed_by: ADMIN,
    });
    expect(
      (await db.query("SELECT status,note,processed_by FROM transactions")).rows[0],
    ).toMatchObject({
      status: "successful",
      note: "Withdraw successful — approved by admin",
      processed_by: ADMIN,
    });
    expect((await db.query("SELECT balance FROM wallets WHERE user_id=$1", [ADMIN])).rows).toEqual([
      { balance: "8000" },
    ]);
    const audit = (
      await db.query<{
        actor_id: string;
        action: string;
        entity_id: string;
        details: Record<string, unknown>;
      }>("SELECT * FROM audit_logs")
    ).rows;
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      actor_id: ADMIN,
      action: "withdrawal_approve",
      entity_id: WITHDRAWAL,
    });
    expect(audit[0]?.details).toMatchObject({
      amount: 2000,
      from: "pending",
      to: "successful",
      agent: true,
      reviewed_by: ADMIN,
    });
    expect(audit[0]?.details["reviewed_at"]).toBeTruthy();
    expect(JSON.stringify(audit[0]?.details)).not.toContain("DEMO");
    await expect(approve(db)).rejects.toThrow("Cannot approve");
  } finally {
    await db.close();
  }
});

it("an ordinary customer remains approved and pending provider settlement", async () => {
  const db = await database(false);
  try {
    await db.exec(`INSERT INTO user_roles VALUES('${ADMIN}','admin')`);
    const result = await approve(db);
    expect(result.rows[0]?.admin_withdrawal_action).toMatchObject({
      status: "approved",
      agent: false,
    });
    expect((await db.query("SELECT status FROM withdrawals")).rows).toEqual([
      { status: "approved" },
    ]);
    expect((await db.query("SELECT status,note FROM transactions")).rows).toEqual([
      { status: "pending", note: "Withdrawal request" },
    ]);
    expect((await db.query("SELECT balance FROM wallets WHERE user_id=$1", [ADMIN])).rows).toEqual([
      { balance: "8000" },
    ]);
    expect(
      (await db.query<{ details: Record<string, unknown> }>("SELECT details FROM audit_logs"))
        .rows[0]?.details,
    ).toMatchObject({ amount: 2000, from: "pending", to: "approved", agent: false });
  } finally {
    await db.close();
  }
});

it("admin cannot mark an ordinary customer as an agent demo account", async () => {
  const db = await database(false);
  try {
    await db.exec(`INSERT INTO user_roles VALUES('${ADMIN}','admin')`);
    await expect(
      db.query(`SELECT admin_set_agent_demo('${OTHER}',true,'${ADMIN}')`),
    ).rejects.toThrow("Only agent accounts");
    expect((await db.query("SELECT is_demo FROM wallets WHERE user_id=$1", [OTHER])).rows).toEqual([
      { is_demo: false },
    ]);
  } finally {
    await db.close();
  }
});
