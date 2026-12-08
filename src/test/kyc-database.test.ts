// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, expect, it } from "vitest";

let db: PGlite;
const owner = "11111111-1111-4111-8111-111111111111";
const stranger = "22222222-2222-4222-8222-222222222222";
const deposit = "33333333-3333-4333-8333-333333333333";
const front = "44444444-4444-4444-8444-444444444444";
const otherUpload = "55555555-5555-4555-8555-555555555555";

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
    CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT coalesce(current_setting('test.admin',true),'false')='true' $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY);
    CREATE TABLE public.transactions(id uuid PRIMARY KEY,user_id uuid,type text,status text,amount numeric,provider text,created_at timestamptz DEFAULT now(),updated_at timestamptz DEFAULT now());
    CREATE TABLE public.payment_records(transaction_id uuid,verified boolean,provider text);
    CREATE TABLE public.audit_logs(actor_id uuid,action text,entity text,entity_id text,details jsonb);
    CREATE TABLE storage.objects(bucket_id text,name text);
    INSERT INTO public.profiles VALUES('${owner}'),('${stranger}');
  `);
  await db.exec(readFileSync("drizzle/migrations/0010_deposit_gated_private_kyc.sql", "utf8"));
}, 20000);
afterAll(async () => {
  await db.close();
});

it("keeps KYC locked for pending, failed and unverified deposits", async () => {
  await db.exec(`INSERT INTO public.transactions(id,user_id,type,status,amount,provider) VALUES('${deposit}','${owner}','deposit','pending',35000,'ABLINER');
    INSERT INTO public.payment_records VALUES('${deposit}',false,'ABLINER');`);
  expect((await db.query("SELECT * FROM public.user_kyc")).rows).toHaveLength(0);
  await db.exec(`UPDATE public.transactions SET status='failed' WHERE id='${deposit}'`);
  expect((await db.query("SELECT * FROM public.user_kyc")).rows).toHaveLength(0);
  await db.exec(`UPDATE public.transactions SET status='successful' WHERE id='${deposit}'`);
  expect((await db.query("SELECT * FROM public.user_kyc")).rows).toHaveLength(0);
});

it("unlocks after provider confirmation and preserves access after reversal", async () => {
  await db.exec(
    `UPDATE public.payment_records SET verified=true WHERE transaction_id='${deposit}'`,
  );
  expect(
    (await db.query("SELECT kyc_unlocked,first_successful_deposit FROM public.user_kyc")).rows,
  ).toEqual([{ kyc_unlocked: true, first_successful_deposit: deposit }]);
  await db.exec(`UPDATE public.transactions SET status='reversed' WHERE id='${deposit}'`);
  expect((await db.query("SELECT kyc_unlocked FROM public.user_kyc")).rows).toEqual([
    { kyc_unlocked: true },
  ]);
});

it("denies locked accounts and another user's uploads", async () => {
  await db.exec(
    `INSERT INTO public.kyc_uploads VALUES('${front}','${owner}','${owner}/front.png','image/png',100,now()),('${otherUpload}','${stranger}','${stranger}/front.png','image/png',100,now())`,
  );
  await expect(
    db.query(
      `SELECT public.submit_kyc_application('${stranger}','passport','TZ123','${otherUpload}')`,
    ),
  ).rejects.toThrow();
  await expect(
    db.query(
      `SELECT public.submit_kyc_application('${owner}','passport','TZ123','${otherUpload}')`,
    ),
  ).rejects.toThrow();
  expect((await db.query("SELECT * FROM public.kyc_applications")).rows).toHaveLength(0);
});

it("prevents duplicate pending submissions and non-admin review", async () => {
  await db.query(`SELECT public.submit_kyc_application('${owner}','passport','TZ123','${front}')`);
  await expect(
    db.query(`SELECT public.submit_kyc_application('${owner}','passport','TZ123','${front}')`),
  ).rejects.toThrow();
  await db.exec(`SET test.uid='${stranger}'; SET test.admin='false';`);
  await expect(
    db.query("SELECT public.admin_review_kyc(id,true) FROM public.kyc_applications"),
  ).rejects.toThrow();
  expect((await db.query("SELECT kyc_status FROM public.user_kyc")).rows).toEqual([
    { kyc_status: "pending" },
  ]);
});

it("requires a rejection reason, records it and permits resubmission", async () => {
  await db.exec(`SET test.uid='${stranger}'; SET test.admin='true';`);
  await expect(
    db.query("SELECT public.admin_review_kyc(id,false,'') FROM public.kyc_applications"),
  ).rejects.toThrow();
  await db.query(
    "SELECT public.admin_review_kyc(id,false,'Picha haiko wazi') FROM public.kyc_applications",
  );
  expect(
    (await db.query("SELECT status,rejection_reason FROM public.kyc_applications")).rows,
  ).toEqual([{ status: "rejected", rejection_reason: "Picha haiko wazi" }]);
  const replacement = "66666666-6666-4666-8666-666666666666";
  await db.exec(
    `INSERT INTO public.kyc_uploads VALUES('${replacement}','${owner}','${owner}/replacement.png','image/png',100,now())`,
  );
  await db.query(
    `SELECT public.submit_kyc_application('${owner}','passport','TZ123','${replacement}')`,
  );
  expect((await db.query("SELECT kyc_status FROM public.user_kyc")).rows).toEqual([
    { kyc_status: "pending" },
  ]);
});

it("approves atomically with an audit record and disallows reviewing twice", async () => {
  await db.query(
    "SELECT public.admin_review_kyc(id,true) FROM public.kyc_applications WHERE status='pending'",
  );
  expect(
    (await db.query("SELECT kyc_status,verified_at IS NOT NULL AS dated FROM public.user_kyc"))
      .rows,
  ).toEqual([{ kyc_status: "verified", dated: true }]);
  expect(
    (await db.query("SELECT action FROM public.audit_logs WHERE action='kyc_verified'")).rows,
  ).toEqual([{ action: "kyc_verified" }]);
  await expect(
    db.query(
      "SELECT public.admin_review_kyc(id,true) FROM public.kyc_applications WHERE status='verified'",
    ),
  ).rejects.toThrow();
});
