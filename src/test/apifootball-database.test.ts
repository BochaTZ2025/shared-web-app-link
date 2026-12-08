// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
it("imports real odds atomically, preserves manual prices, suspends missing markets and rejects stale live legs", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql AS $$ SELECT current_setting('test.role',true) $$; SELECT set_config('test.role','service_role',false);
 CREATE TYPE public.match_status AS ENUM('upcoming','live','finished','suspended','cancelled');
 CREATE TABLE sports(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text);INSERT INTO sports(slug) VALUES('football');
 CREATE TABLE leagues(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sport_id uuid,name text,country text);
 CREATE TABLE teams(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sport_id uuid,name text);
 CREATE TABLE matches(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),league_id uuid,home_team_id uuid,away_team_id uuid,kickoff_at timestamptz,status match_status,published boolean,home_score integer,away_score integer,minute integer,provider_status text,last_synced_at timestamptz,review_flag text);
 CREATE TABLE markets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),match_id uuid,name text,status text,sort integer,odds_updated_at timestamptz);
 CREATE TABLE odds(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),market_id uuid,label text,price numeric,sort integer,updated_at timestamptz);
 CREATE TABLE bet_legs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),market_id uuid);`);
    await db.exec(readFileSync("drizzle/migrations/0011_apifootball_provider_import.sql", "utf8"));
    await db.exec(readFileSync("drizzle/migrations/0012_apifootball_import_safety.sql", "utf8"));
    const market = {
      key: "live:Fulltime Result:",
      name: "1X2",
      suspended: false,
      options: [
        { label: "1", price: 2.625 },
        { label: "X", price: 3.2 },
        { label: "2", price: 1.425 },
      ],
    };
    const f = {
      id: "854465",
      league_id: "10",
      league_name: "League",
      country_name: "TZ",
      home_id: "1",
      home_name: "Home",
      away_id: "2",
      away_name: "Away",
      kickoff: "2026-11-04T06:00:00Z",
      status: "live",
      provider_status: "45",
      minute: 45,
      home_score: 0,
      away_score: 0,
      markets: [market],
    };
    const apply = (row: unknown) =>
      db.query("SELECT import_apifootball($1::jsonb)", [JSON.stringify([row])]);
    await apply(f);
    expect(
      (await db.query<{ price: string }>("SELECT price FROM odds WHERE label='1'")).rows[0]?.price,
    ).toBe("2.63");
    market.options[0] = { label: "1", price: 2.75 };
    await apply(f);
    expect(
      (await db.query<{ price: string }>("SELECT price FROM odds WHERE label='1'")).rows[0]?.price,
    ).toBe("2.75");
    expect(
      (await db.query<{ count: number }>("SELECT count(*)::int count FROM matches")).rows[0]?.count,
    ).toBe(1);
    await db.exec(
      "SELECT set_config('sportwin.provider_import','off',false); UPDATE odds SET price=4 WHERE label='1';",
    );
    market.options[0] = { label: "1", price: 2.8 };
    await apply(f);
    expect(
      (await db.query<{ price: string }>("SELECT price FROM odds WHERE label='1'")).rows[0]?.price,
    ).toBe("4");
    await db.exec(
      "UPDATE markets SET provider_manual_override=false; UPDATE markets SET odds_updated_at=now()-interval '3 minutes';",
    );
    await expect(
      db.query("INSERT INTO bet_legs(market_id) SELECT id FROM markets"),
    ).rejects.toThrow("Odds za live");
    await apply({ ...f, markets: [] });
    expect((await db.query<{ status: string }>("SELECT status FROM markets")).rows[0]?.status).toBe(
      "suspended",
    );
    await db.exec("SELECT set_config('test.role','authenticated',false)");
    await expect(apply(f)).rejects.toThrow("Service only");
  } finally {
    await db.close();
  }
});
