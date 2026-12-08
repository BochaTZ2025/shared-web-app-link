import { expect, it } from "vitest";
import { screenshotFixtures } from "@/lib/screenshot-fixtures";
import { videoFixtureDraft } from "@/lib/video-fixtures";
import { validateFixtureBatch } from "@/lib/fixture-entry";

it("preserves the supplied Albania kickoff and all three Dinamo prices", () => {
  const row = screenshotFixtures.find((f) => f.home === "FC Dinamo City");
  if (!row) throw new Error("Missing supplied Dinamo fixture");
  expect(
    validateFixtureBatch([videoFixtureDraft(row)], false, Date.parse("2026-11-08T05:12:00Z"))[0],
  ).toEqual({
    home: "FC Dinamo City",
    away: "Skenderbeu Korce",
    kickoff: "2026-11-08T15:00:00.000Z",
    p1: 2.2,
    px: 3.3,
    p2: 3.1,
  });
});

it("keeps November 15 Argentina midnight kickoff on the supplied calendar date", () => {
  const row = screenshotFixtures.find((f) => f.home === "CA Banfield");
  if (!row) throw new Error("Missing supplied Banfield fixture");
  expect(
    validateFixtureBatch([videoFixtureDraft(row)], false, Date.parse("2026-11-08T05:12:00Z"))[0],
  ).toEqual({
    home: "CA Banfield",
    away: "Boca Juniors",
    kickoff: "2026-11-14T22:00:00.000Z",
    p1: 6,
    px: 3.7,
    p2: 1.58,
  });
});

it("preserves Austrian prices and omits the clipped Australian fixture", () => {
  expect(screenshotFixtures.find((f) => f.home === "FK Austria Wien")).toMatchObject({
    kickoff: "2026-11-22T19:00",
    p1: "6.00",
    px: "4.70",
    p2: "1.43",
  });
  expect(
    screenshotFixtures.some(
      (f) => f.home === "Melbourne Victory FC" && f.kickoff.startsWith("2026-11-08"),
    ),
  ).toBe(false);
  expect(screenshotFixtures).toHaveLength(74);
});

it("preserves current displayed Belgium prices instead of the crossed-out prices", () => {
  expect(screenshotFixtures.find((f) => f.home === "Club Brugge")).toMatchObject({
    kickoff: "2026-11-08T15:30",
    p1: "1.52",
    px: "5.05",
    p2: "5.83",
  });
  expect(screenshotFixtures.find((f) => f.home === "KAA Gent")).toMatchObject({
    kickoff: "2026-11-08T18:00",
    p1: "1.46",
    px: "4.89",
    p2: "7.17",
  });
});

it("preserves Brazil overnight kickoff and excludes the locked fixture", () => {
  const row = screenshotFixtures.find((f) => f.home === "Goias EC GO");
  if (!row) throw new Error("Missing supplied Goias fixture");
  expect(
    validateFixtureBatch([videoFixtureDraft(row)], false, Date.parse("2026-11-08T05:14:00Z"))[0],
  ).toEqual({
    home: "Goias EC GO",
    away: "AA Ponte Preta SP",
    kickoff: "2026-11-08T22:15:00.000Z",
    p1: 1.12,
    px: 8.7,
    p2: 20,
  });
  expect(screenshotFixtures.some((f) => f.home === "Londrina EC PR")).toBe(false);
});
