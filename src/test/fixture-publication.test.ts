// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("publishes new supplied fixtures atomically, skips duplicates and rejects non-admin callers", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '11111111-1111-1111-1111-111111111111'::uuid $$;
      CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.admin',true) = 'yes' $$;
      CREATE FUNCTION public.log_audit(text,text,text,jsonb) RETURNS void LANGUAGE sql AS $$ SELECT $$;
      CREATE TABLE sports(id uuid PRIMARY KEY,slug text);
      CREATE TABLE leagues(id uuid PRIMARY KEY,sport_id uuid);
      CREATE TABLE teams(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sport_id uuid,name text);
      CREATE TABLE matches(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),league_id uuid,home_team_id uuid,away_team_id uuid,kickoff_at timestamptz,status text,published boolean);
      CREATE TABLE markets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),match_id uuid,name text,sort int);
      CREATE TABLE odds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),market_id uuid,label text,price numeric,sort int);
      INSERT INTO sports VALUES ('22222222-2222-2222-2222-222222222222','football');
      INSERT INTO leagues VALUES ('33333333-3333-3333-3333-333333333333','22222222-2222-2222-2222-222222222222');
      SELECT set_config('test.admin','yes',false);`);
    await db.exec(
      readFileSync("drizzle/migrations/0025_fixture_automatic_publication.sql", "utf8"),
    );
    const fixtures = [
      {
        home: "FC Dinamo City",
        away: "Skenderbeu Korce",
        kickoff: "2099-11-08T15:00:00Z",
        p1: 2.2,
        px: 3.3,
        p2: 3.1,
      },
    ];
    const apply = () =>
      db.query<{ result: { published: number; skipped: number } }>(
        "SELECT admin_create_fixtures($1::uuid,$2::jsonb) result",
        ["33333333-3333-3333-3333-333333333333", JSON.stringify(fixtures)],
      );
    expect((await apply()).rows[0]?.result.published).toBe(1);
    expect(
      (await db.query<{ published: boolean }>("SELECT published FROM matches")).rows[0]?.published,
    ).toBe(true);
    expect((await apply()).rows[0]?.result).toMatchObject({ published: 0, skipped: 1 });
    expect(
      (await db.query<{ count: number }>("SELECT count(*)::int count FROM matches")).rows[0]?.count,
    ).toBe(1);
    expect(
      (await db.query<{ price: string }>("SELECT price FROM odds WHERE label='1'")).rows[0]?.price,
    ).toBe("2.2");
    await db.exec("SELECT set_config('test.admin','no',false)");
    await expect(apply()).rejects.toThrow("msimamizi");
  } finally {
    await db.close();
  }
}, 20000);
