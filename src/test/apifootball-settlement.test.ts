// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, it, expect } from "vitest";

let db: PGlite;
const mid = "00000000-0000-0000-0000-000000000001";
const market = "00000000-0000-0000-0000-000000000002";
const uid = "00000000-0000-0000-0000-000000000003";
const bid = "00000000-0000-0000-0000-000000000004";
const payload = {
  id: "90",
  status: "finished",
  provider_status: "Finished",
  regular_home: 2,
  regular_away: 1,
};
const apply = (f: unknown = payload) =>
  db.query<{ result: { settled: number; flagged: number } }>(
    "SELECT settle_apifootball($1::jsonb) result",
    [JSON.stringify([f])],
  );
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
 CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role',true) $$;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
 CREATE FUNCTION is_staff(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$;
 CREATE TYPE bet_status AS ENUM('pending','won','lost','void'); CREATE TYPE leg_result AS ENUM('pending','won','lost','void'); CREATE TYPE tx_type AS ENUM('adjustment','bet_refund','bet_win');
 CREATE TABLE matches(id uuid PRIMARY KEY,apifootball_id text,status text,provider_status text,last_synced_at timestamptz,review_flag text);
 CREATE TABLE markets(id uuid PRIMARY KEY,match_id uuid,provider_key text,provider_manual_override boolean DEFAULT false,status text);
 CREATE TABLE odds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),market_id uuid,label text,price numeric,result leg_result DEFAULT 'pending',updated_at timestamptz);
 CREATE TABLE bets(id uuid PRIMARY KEY,user_id uuid,stake numeric,payout numeric DEFAULT 0,payout_config jsonb,status bet_status DEFAULT 'pending',gross_win numeric,win_bonus numeric,bonus_pct numeric,tax numeric,final_payout numeric,settled_at timestamptz);
 CREATE TABLE bet_legs(bet_id uuid,market_id uuid,odd_id uuid,price numeric,result leg_result DEFAULT 'pending');
 CREATE TABLE wallets(user_id uuid,balance numeric,updated_at timestamptz);
 CREATE TABLE transactions(user_id uuid,type tx_type,amount numeric,status text,reference text,provider text,balance_after numeric,note text,processed_by uuid);
 CREATE TABLE settlements(market_id uuid,winning_odd_ids uuid[],is_void boolean,is_correction boolean,bets_affected integer,note text,settled_by uuid);
 CREATE FUNCTION log_audit(text,text,text,jsonb) RETURNS void LANGUAGE sql AS $$ SELECT $$;
 CREATE FUNCTION payout_config() RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
 CREATE FUNCTION calc_payout(stake numeric,prices numeric[],cfg jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$ DECLARE p numeric:=stake; v numeric; BEGIN FOREACH v IN ARRAY prices LOOP p:=p*v; END LOOP; RETURN jsonb_build_object('payout',p,'gross',p,'bonus',0,'bonus_pct',0,'tax',0); END $$;`);
  const betting = readFileSync("drizzle/migrations/0001_sportwin_betting_functions.sql", "utf8");
  await db.exec(
    betting.slice(
      betting.indexOf("create or replace function public._evaluate_bet"),
      betting.indexOf("create or replace function public.settle_match"),
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/20261115040552_6362aed1-4ba4-4b23-831a-b9f21201b6a3.sql",
      "utf8",
    ),
  );
}, 30000);
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  await db.exec(`TRUNCATE bet_legs,bets,odds,markets,matches,wallets,transactions,settlements;
 SELECT set_config('test.role','service_role',false);
 INSERT INTO matches VALUES('${mid}','90','finished','Finished',now(),null,null);
 INSERT INTO markets VALUES('${market}','${mid}','prematch:1X2',false,'suspended');
 INSERT INTO odds(market_id,label,price) VALUES('${market}','1',2),('${market}','X',3),('${market}','2',4);
 INSERT INTO bets(id,user_id,stake) VALUES('${bid}','${uid}',100);
 INSERT INTO wallets VALUES('${uid}',900,now());
 INSERT INTO bet_legs(bet_id,market_id,odd_id,price) SELECT '${bid}',market_id,id,price FROM odds WHERE label='1';`);
});
it("marks a correct 90-minute selection Won and credits the persisted wager once", async () => {
  expect((await apply()).rows[0]?.result.settled).toBe(1);
  expect((await db.query("SELECT status,payout FROM bets")).rows[0]).toEqual({
    status: "won",
    payout: "200",
  });
  expect(
    (await db.query<{ balance: string }>("SELECT balance FROM wallets")).rows[0]?.balance,
  ).toBe("1100");
  await apply();
  expect(
    (await db.query<{ n: number }>("SELECT count(*)::int n FROM transactions")).rows[0]?.n,
  ).toBe(1);
  expect(
    (await db.query<{ balance: string }>("SELECT balance FROM wallets")).rows[0]?.balance,
  ).toBe("1100");
});
it("marks an incorrect 90-minute selection Lost without credit", async () => {
  await apply({ ...payload, regular_home: 0, regular_away: 1 });
  expect((await db.query("SELECT status,payout FROM bets")).rows[0]).toEqual({
    status: "lost",
    payout: "0",
  });
  expect(
    (await db.query<{ balance: string }>("SELECT balance FROM wallets")).rows[0]?.balance,
  ).toBe("900");
});
it("waits for the final whistle instead of settling on minute 90", async () => {
  await apply({ ...payload, provider_status: "90'", status: "live" });
  expect((await db.query<{ status: string }>("SELECT status FROM bets")).rows[0]?.status).toBe(
    "pending",
  );
});
it("does not settle missing regular-time scores", async () => {
  await apply({ ...payload, regular_home: null });
  expect((await db.query<{ status: string }>("SELECT status FROM bets")).rows[0]?.status).toBe(
    "pending",
  );
});
it("preserves unsupported and manually overridden markets for admin", async () => {
  await db.exec("UPDATE markets SET provider_manual_override=true");
  await apply();
  expect((await db.query<{ status: string }>("SELECT status FROM bets")).rows[0]?.status).toBe(
    "pending",
  );
  await db.exec(
    "UPDATE markets SET provider_manual_override=false,provider_key='prematch:Asian Handicap (0.25)'",
  );
  await apply();
  expect((await db.query<{ status: string }>("SELECT status FROM bets")).rows[0]?.status).toBe(
    "pending",
  );
});
it("flags corrected provider results without reversing credited funds", async () => {
  await apply();
  expect(
    (await apply({ ...payload, regular_home: 0, regular_away: 1 })).rows[0]?.result.flagged,
  ).toBe(1);
  expect(
    (await db.query<{ balance: string }>("SELECT balance FROM wallets")).rows[0]?.balance,
  ).toBe("1100");
});
it("rejects customer calls to automatic settlement", async () => {
  await db.exec("SELECT set_config('test.role','authenticated',false)");
  await expect(apply()).rejects.toThrow("Service only");
});
it("keeps a winning accumulator pending until every selection has finished", async () => {
  await db.exec(
    `INSERT INTO bet_legs(bet_id,market_id,price) VALUES('${bid}',gen_random_uuid(),3)`,
  );
  await apply();
  expect((await db.query("SELECT status,payout FROM bets")).rows[0]).toEqual({
    status: "pending",
    payout: "0",
  });
});
