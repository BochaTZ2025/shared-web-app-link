// Presentation-only examples. Never used by wallet or wagering handlers.
const robots = [
  { id: "BOT-01", stake: 1000, target: 1.24 },
  { id: "BOT-02", stake: 500, target: 1.68 },
  { id: "BOT-03", stake: 2000, target: 2.15 },
  { id: "BOT-04", stake: 300, target: 2.82 },
  { id: "BOT-05", stake: 1500, target: 3.6 },
  { id: "BOT-06", stake: 800, target: 5.1 },
];

export function aviatorDemoFrame(tick: number) {
  const second = Math.max(0, Math.floor(tick)) % 20;
  const multiplier = Math.min(3.25, 1 + second * 0.15);
  const ended = second >= 15;
  return {
    multiplier,
    ended,
    rows: robots.map((robot) => {
      const cashed = robot.target <= multiplier;
      return {
        ...robot,
        status: cashed ? ("cashed" as const) : ended ? ("crashed" as const) : ("flying" as const),
        payout: cashed ? Math.round(robot.stake * robot.target) : 0,
      };
    }),
  };
}
