// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
it("restarts only revenue at zero, preserves totals and counts future revenue changes", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '00000000-0000-0000-0000-000000000001'::uuid $$; CREATE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$; CREATE TABLE public.bets(stake numeric,payout numeric); INSERT INTO public.bets VALUES(35000,10000); CREATE TABLE public.wallets(balance numeric); INSERT INTO public.wallets VALUES(90000); CREATE TABLE public.agent_commissions(amount numeric); INSERT INTO public.agent_commissions VALUES(1750); CREATE TABLE public.transactions(amount numeric); INSERT INTO public.transactions VALUES(35000);`,
    );
    await db.exec(
      readFileSync("drizzle/migrations/0014_admin_revenue_reporting_baseline.sql", "utf8"),
    );
    const revenue = async () =>
      (await db.query<{ value: string }>(`SELECT admin_revenue_report()->>'revenue' value`)).rows[0]
        ?.value;
    expect(await revenue()).toBe("0");
    expect((await db.query("SELECT * FROM public.wallets")).rows).toEqual([{ balance: "90000" }]);
    expect((await db.query("SELECT * FROM public.agent_commissions")).rows).toEqual([
      { amount: "1750" },
    ]);
    expect((await db.query("SELECT * FROM public.transactions")).rows).toEqual([
      { amount: "35000" },
    ]);
    expect(
      (await db.query("SELECT sum(stake) stake,sum(payout) payout FROM public.bets")).rows,
    ).toEqual([{ stake: "35000", payout: "10000" }]);
    await db.exec("INSERT INTO public.bets VALUES(5000,2000)");
    expect(await revenue()).toBe("3000");
    await db.exec("UPDATE public.bets SET payout=12000 WHERE stake=35000");
    expect(await revenue()).toBe("1000");
    await db.exec(
      "CREATE OR REPLACE FUNCTION public.has_role(uuid,text) RETURNS boolean LANGUAGE sql AS $$ SELECT false $$",
    );
    await expect(revenue()).rejects.toThrow("Not authorized");
  } finally {
    await db.close();
  }
});
