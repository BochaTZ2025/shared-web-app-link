import { createServerFn } from "@tanstack/react-start";
import { readSportFeed } from "./sportapi.server";

// Only public match data; no accounts, wagering, or settlement.
export const getSportFeed = createServerFn({ method: "GET" }).handler(() => readSportFeed());
