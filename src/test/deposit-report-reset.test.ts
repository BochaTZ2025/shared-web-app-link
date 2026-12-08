// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("restarts the deposit report at zero, counts future successes and preserves payments, balances and commissions", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE TABLE public.transactions(id integer PRIMARY KEY, type text, status text, amount numeric);
      CREATE TABLE public.wallets(balance numeric);
      CREATE TABLE public.agent_commissions(amount numeric);
      INSERT INTO public.transactions VALUES(1,'deposit','successful',2000000),(2,'deposit','pending',35000);
      INSERT INTO public.wallets VALUES(2000000);
      INSERT INTO public.agent_commissions VALUES(1750);
      CREATE FUNCTION public.admin_stats() RETURNS jsonb LANGUAGE sql AS $$
        SELECT jsonb_build_object('total_deposits', (select coalesce(sum(amount),0) from public.transactions where type='deposit' and status='successful'));
      $$;
    `);
    await db.exec(readFileSync("drizzle/migrations/0009_restart_admin_deposit_report.sql", "utf8"));
    const total = async () =>
      (await db.query<{ total: string }>("SELECT public.admin_stats()->>'total_deposits' AS total"))
        .rows[0]?.total;
    expect(await total()).toBe("0");
    await db.exec("UPDATE public.transactions SET status='successful' WHERE id=2");
    expect(await total()).toBe("35000");
    await db.exec(
      "INSERT INTO public.transactions(id,type,status,amount) VALUES(3,'deposit','successful',15000)",
    );
    expect(await total()).toBe("50000");
    await db.exec(
      "UPDATE public.transactions SET excluded_from_deposit_report=true WHERE type='deposit' AND status='successful' AND excluded_from_deposit_report=false",
    );
    expect(await total()).toBe("0");
    await db.exec(
      "INSERT INTO public.transactions(id,type,status,amount) VALUES(4,'deposit','successful',35000)",
    );
    expect(await total()).toBe("35000");
    expect(
      (await db.query("SELECT id,type,status,amount FROM public.transactions WHERE id=1")).rows,
    ).toEqual([{ id: 1, type: "deposit", status: "successful", amount: "2000000" }]);
    expect((await db.query("SELECT balance FROM public.wallets")).rows).toEqual([
      { balance: "2000000" },
    ]);
    expect((await db.query("SELECT amount FROM public.agent_commissions")).rows).toEqual([
      { amount: "1750" },
    ]);
  } finally {
    await db.close();
  }
});
