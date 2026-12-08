import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fetchMatches, isVisibleLiveMatch } from "@/lib/matches";

const { query } = vi.hoisted(() => ({
  query: {
    select: vi.fn(),
    eq: vi.fn(),
    order: vi.fn(),
    in: vi.fn(),
    gt: vi.fn(),
    or: vi.fn(),
    range: vi.fn(),
    then: vi.fn(),
  },
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => query } }));

describe("upcoming match availability", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-21T03:51:00Z"));
    for (const name of ["select", "eq", "order", "in", "gt", "or", "range"] as const)
      query[name].mockReturnValue(query);
    query.then.mockImplementation((resolve) => resolve({ data: [], error: null }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });
  it("excludes expired fixtures before the limit so all 135 future matches fit", async () => {
    await fetchMatches({ status: "upcoming" });
    expect(query.gt).toHaveBeenCalledWith("kickoff_at", "2026-10-21T03:51:00.000Z");
    const filterOrder = query.gt.mock.invocationCallOrder[0];
    const limitOrder = query.range.mock.invocationCallOrder[0];
    expect(filterOrder).toBeDefined();
    expect(limitOrder).toBeDefined();
    if (filterOrder === undefined || limitOrder === undefined)
      throw new Error("Match filter or limit was not applied");
    expect(filterOrder).toBeLessThan(limitOrder);
    expect(query.range).toHaveBeenCalledWith(0, 249);
  });
  it("keeps confirmed live fixtures when excluding expired upcoming fixtures", async () => {
    await fetchMatches();
    expect(query.or).toHaveBeenCalledWith(
      "and(status.eq.live,kickoff_at.gt.2026-10-21T00:51:00.000Z),and(status.eq.upcoming,kickoff_at.gt.2026-10-21T03:51:00.000Z)",
    );
  });
  it("hides matches with no real odds and keeps priced live matches after kickoff", async () => {
    query.then.mockImplementation((resolve) =>
      resolve({
        data: [
          { id: "unpriced-live", status: "live", kickoff_at: "2026-10-21T03:00:00Z", markets: [] },
          {
            id: "unpriced-upcoming",
            status: "upcoming",
            kickoff_at: "2026-10-22T03:00:00Z",
            markets: [{ sort: 0, odds: [] }],
          },
          {
            id: "priced-live",
            status: "live",
            kickoff_at: "2026-10-21T03:00:00Z",
            markets: [{ sort: 0, odds: [{ sort: 0, price: 2.35 }] }],
          },
        ],
        error: null,
      }),
    );
    const rows = await fetchMatches();
    expect(rows.map((row) => row.id)).toEqual(["priced-live"]);
    expect(rows[0]?.markets[0]?.odds[0]?.price).toBe(2.35);
  });
  it("removes stale and terminal provider fixtures from Live before pagination", async () => {
    query.then.mockImplementation((resolve) =>
      resolve({
        data: [
          {
            id: "fresh-live",
            status: "live",
            kickoff_at: "2026-10-21T02:00:00Z",
            provider_status: "80",
            markets: [{ sort: 0, odds: [{ sort: 0, price: 2.1 }] }],
          },
          {
            id: "stale-live",
            status: "live",
            kickoff_at: "2026-10-21T00:00:00Z",
            provider_status: "90+",
            markets: [{ sort: 0, odds: [{ sort: 0, price: 2.2 }] }],
          },
          {
            id: "finished-live",
            status: "live",
            kickoff_at: "2026-10-21T03:30:00Z",
            provider_status: "Finished",
            markets: [{ sort: 0, odds: [{ sort: 0, price: 2.3 }] }],
          },
          {
            id: "abandoned-live",
            status: "live",
            kickoff_at: "2026-10-21T03:30:00Z",
            provider_status: "Aban.",
            markets: [{ sort: 0, odds: [{ sort: 0, price: 2.4 }] }],
          },
        ],
        error: null,
      }),
    );
    const rows = await fetchMatches({ status: "live" });
    expect(rows.map((row) => row.id)).toEqual(["fresh-live"]);
    expect(query.gt).toHaveBeenCalledWith("kickoff_at", "2026-10-21T00:51:00.000Z");
  });
  it("hides Live at the 180-minute boundary without changing settlement status", () => {
    const now = new Date("2026-10-21T03:51:00Z").getTime();
    const match = {
      status: "live" as const,
      kickoff_at: "2026-10-21T00:51:00Z",
      provider_status: "90+",
    };
    expect(isVisibleLiveMatch(match, now)).toBe(false);
    expect(isVisibleLiveMatch({ ...match, kickoff_at: "2026-10-21T00:52:00Z" }, now)).toBe(true);
    expect(match.status).toBe("live");
  });
  it("includes every supplied match and odds beyond the old 400-match cutoff", async () => {
    const fixtures = Array.from({ length: 501 }, (_, i) => ({
      id: `fixture-${i}`,
      status: "upcoming",
      kickoff_at: "2026-10-22T04:00:00Z",
      markets: [{ id: `market-${i}`, sort: 0, odds: [{ id: `odd-${i}`, sort: 0, price: 2.35 }] }],
    }));
    query.then.mockImplementation((resolve) => {
      const calls = query.range.mock.calls;
      const [start, end] = calls[calls.length - 1] ?? [0, -1];
      return resolve({ data: fixtures.slice(start, end + 1), error: null });
    });
    const rows = await fetchMatches();
    expect(rows).toHaveLength(501);
    expect(rows[500]?.markets[0]?.odds[0]?.price).toBe(2.35);
    expect(query.range.mock.calls).toEqual([
      [0, 249],
      [250, 499],
      [500, 749],
    ]);
  });
  it("searches beyond the first page and respects an explicitly requested limit", async () => {
    const fixtures = Array.from({ length: 251 }, (_, i) => ({
      id: `fixture-${i}`,
      status: "upcoming",
      kickoff_at: "2026-10-22T04:00:00Z",
      home: { name: i === 250 ? "Target United" : "Other" },
      away: { name: "Away" },
      league: { name: "League", country: "Tanzania" },
      markets: [{ id: "m", sort: 0, odds: [{ id: "o", sort: 0, price: 2 }] }],
    }));
    query.then.mockImplementation((resolve) => {
      const calls = query.range.mock.calls;
      const [start, end] = calls[calls.length - 1] ?? [0, -1];
      return resolve({ data: fixtures.slice(start, end + 1), error: null });
    });
    expect((await fetchMatches({ search: "Target" })).map((m) => m.id)).toEqual(["fixture-250"]);
    query.range.mockClear();
    expect(await fetchMatches({ limit: 30 })).toHaveLength(30);
    expect(query.range).toHaveBeenCalledWith(0, 29);
  });
  it("removes an upcoming match that expires while the request is in flight", async () => {
    query.then.mockImplementation((resolve) =>
      resolve({
        data: [
          {
            id: "expired",
            status: "upcoming",
            kickoff_at: "2026-10-21T03:51:00Z",
            markets: [{ id: "m", sort: 0, odds: [{ id: "o", sort: 0, price: 2 }] }],
          },
          {
            id: "future",
            status: "upcoming",
            kickoff_at: "2026-10-21T04:00:00Z",
            markets: [{ id: "m", sort: 0, odds: [{ id: "o", sort: 0, price: 2 }] }],
          },
        ],
        error: null,
      }),
    );
    expect((await fetchMatches({ status: "upcoming" })).map((m) => m.id)).toEqual(["future"]);
  });
  it("removes today's supplied fixture exactly at Tanzania kickoff while retaining later fixtures", async () => {
    vi.setSystemTime(new Date("2026-11-12T08:00:00Z"));
    query.then.mockImplementation((resolve) =>
      resolve({
        data: [
          {
            id: "thailand-qatar",
            status: "upcoming",
            kickoff_at: "2026-11-12T11:00:00+03:00",
            markets: [{ sort: 1, odds: [{ sort: 1, price: 3.1 }] }],
          },
          {
            id: "apia-adelaide",
            status: "upcoming",
            kickoff_at: "2026-11-12T11:30:00+03:00",
            markets: [{ sort: 1, odds: [{ sort: 1, price: 1.28 }] }],
          },
        ],
        error: null,
      }),
    );
    const rows = await fetchMatches({ status: "upcoming" });
    expect(rows.map((row) => row.id)).toEqual(["apia-adelaide"]);
    expect(rows[0]?.markets[0]?.odds[0]?.price).toBe(1.28);
    expect(query.gt).toHaveBeenCalledWith("kickoff_at", "2026-11-12T08:00:00.000Z");
  });
  it("on 23 October excludes past video fixtures without changing future fixture dates", async () => {
    vi.setSystemTime(new Date("2026-10-23T03:34:00Z"));
    query.then.mockImplementation((resolve) =>
      resolve({
        data: [
          {
            id: "past-video",
            status: "upcoming",
            kickoff_at: "2026-10-19T17:00:00Z",
            markets: [{ id: "m", sort: 0, odds: [{ id: "o", sort: 0, price: 2 }] }],
          },
          {
            id: "kickoff-now",
            status: "upcoming",
            kickoff_at: "2026-10-23T03:34:00Z",
            markets: [{ id: "m", sort: 0, odds: [{ id: "o", sort: 0, price: 2 }] }],
          },
          {
            id: "future-video",
            status: "upcoming",
            kickoff_at: "2026-10-24T13:00:00Z",
            markets: [{ id: "m", sort: 0, odds: [{ id: "o", sort: 0, price: 2 }] }],
          },
        ],
        error: null,
      }),
    );
    const rows = await fetchMatches({ status: "upcoming" });
    expect(rows.map((m) => [m.id, m.kickoff_at])).toEqual([
      ["future-video", "2026-10-24T13:00:00Z"],
    ]);
    expect(query.gt).toHaveBeenCalledWith("kickoff_at", "2026-10-23T03:34:00.000Z");
  });
});
