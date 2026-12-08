// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const UGANDA = "00000000-0000-0000-0000-000000000011";
const KENYA = "00000000-0000-0000-0000-000000000012";
const TANZANIA = "00000000-0000-0000-0000-000000000013";

it("registers Uganda with a UGX wallet, defaults Tanzania to TZS and rejects Kenya", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,raw_user_meta_data jsonb);
      CREATE TABLE profiles(id uuid PRIMARY KEY,full_name text,phone text,email text,country text);
      CREATE TABLE user_roles(user_id uuid,role text);
      CREATE TABLE wallets(user_id uuid,balance numeric,is_demo boolean,currency text);
      CREATE TABLE agents(user_id uuid,promo_code text,status text);
      CREATE TABLE referral_attributions(user_id uuid PRIMARY KEY,agent_id uuid,promo_code text);
      CREATE FUNCTION public.country_currency(c text) RETURNS text LANGUAGE sql AS $$ SELECT CASE c WHEN 'UG' THEN 'UGX' WHEN 'KE' THEN 'KES' WHEN 'RW' THEN 'RWF' ELSE 'TZS' END $$;`);
    await db.exec(
      readFileSync(
        "supabase/migrations/20261124043956_d3c44593-980b-430b-a675-12d17894bb0b.sql",
        "utf8",
      ),
    );
    await db.exec(
      `CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();`,
    );
    await db.query(
      `INSERT INTO auth.users VALUES($1,'256772345678@accounts.bongobet.live','{"country":"UG","phone":"0772345678"}')`,
      [UGANDA],
    );
    await db.query(
      `INSERT INTO auth.users VALUES($1,'255751234567@accounts.bongobet.live','{"country":"TZ","phone":"0751234567"}')`,
      [TANZANIA],
    );
    expect((await db.query("SELECT country FROM profiles WHERE id=$1", [UGANDA])).rows).toEqual([
      { country: "UG" },
    ]);
    expect(
      (await db.query("SELECT currency FROM wallets WHERE user_id=$1", [UGANDA])).rows,
    ).toEqual([{ currency: "UGX" }]);
    expect(
      (await db.query("SELECT currency FROM wallets WHERE user_id=$1", [TANZANIA])).rows,
    ).toEqual([{ currency: "TZS" }]);
    await expect(
      db.query(
        `INSERT INTO auth.users VALUES($1,'254712345678@accounts.bongobet.live','{"country":"KE","phone":"0712345678"}')`,
        [KENYA],
      ),
    ).rejects.toThrow("Tanzania na Uganda tu");
    expect(
      (await db.query("SELECT count(*)::int AS count FROM auth.users WHERE id=$1", [KENYA])).rows,
    ).toEqual([{ count: 0 }]);
  } finally {
    await db.close();
  }
});
