import type { BetRow } from "@/lib/bets";
import { tsh } from "@/lib/settings-payout";
import { ticketTime } from "@/lib/format";

/** Export actual winning ticket data, styled like the supplied ticket reference. */
export async function renderReceipt(b: BetRow): Promise<Blob> {
  await document.fonts.ready;
  const token = (name: string) => {
    const probe = document.createElement("span");
    probe.style.color = `var(${name})`;
    document.body.appendChild(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  };
  const colors = {
    background: token("--account-background"),
    panel: token("--account-panel"),
    foreground: token("--payment-foreground"),
    paper: token("--payment-background"),
    light: token("--account-foreground"),
    muted: token("--payment-muted"),
    green: token("--primary"),
    band: token("--share-highlight"),
    red: token("--nav"),
    onRed: token("--nav-foreground"),
  };
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Picha haipatikani.");
  const font = (size: number, weight = 500, italic = false) =>
    `${italic ? "italic " : ""}${weight} ${size}px Outfit, sans-serif`;
  const wrap = (value: string, width: number, size: number, weight = 500) => {
    ctx.font = font(size, weight);
    const lines: string[] = [];
    let line = "";
    for (const word of value.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width > width && line) {
        lines.push(line);
        line = "";
      }
      // Even unusually long team/market words remain inside the ticket.
      for (const char of word) {
        if (ctx.measureText(line + char).width > width && line) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
      line += " ";
    }
    if (line.trim()) lines.push(line.trim());
    return lines;
  };
  const legs = b.bet_legs.map((leg) => ({
    leg,
    teams: wrap(leg.match_label, 890, 34),
    market: wrap(leg.market_name, 890, 28),
    selection: wrap(leg.selection_label, 690, 38, 700),
  }));
  const rowHeights = legs.map(
    ({ teams, market, selection }) =>
      52 + selection.length * 46 + teams.length * 42 + market.length * 36,
  );
  canvas.height = 890 + rowHeights.reduce((sum, height) => sum + height, 0) + 96;
  const x = ctx;
  const text = (
    value: string,
    left: number,
    top: number,
    size: number,
    color: string,
    weight = 500,
    align: CanvasTextAlign = "left",
    italic = false,
    maxWidth?: number,
  ) => {
    x.font = font(size, weight, italic);
    x.fillStyle = color;
    x.textAlign = align;
    x.fillText(value, left, top, maxWidth);
    x.textAlign = "left";
  };
  const rect = (left: number, top: number, width: number, height: number, color: string) => {
    x.fillStyle = color;
    x.fillRect(left, top, width, height);
  };
  rect(0, 0, 1080, canvas.height, colors.background);
  rect(0, 0, 1080, 126, colors.red);
  text("WinPari", 34, 77, 54, colors.onRed, 800, "left", true);
  text("Betslip · WON", 1038, 52, 34, colors.onRed, 700, "right", true);
  text(ticketTime(b.placed_at), 1038, 94, 24, colors.onRed, 500, "right", false, 590);
  text("Mkeka ulioshinda", 540, 207, 34, colors.light, 600, "center", true);
  text(b.bet_code ?? b.id.slice(0, 8), 540, 294, 76, colors.green, 800, "center", true, 950);
  rect(250, 337, 580, 104, colors.panel);
  text("Odds", 280, 403, 36, colors.light, 600, "left", true);
  text(Number(b.total_odds).toFixed(2), 798, 403, 42, colors.light, 700, "right", true, 310);
  rect(250, 439, 580, 3, colors.green);
  const summary: [string, string][] = [
    ["Stake", `TZS ${tsh(b.stake)}`],
    [`Win Bonus (${Number(b.bonus_pct)}%)`, `TZS ${tsh(b.win_bonus)}`],
    [`Tax (${Number(b.tax_rate)}%)`, `TZS ${tsh(b.tax)}`],
    ["Payout", `TZS ${tsh(b.payout)}`],
  ];
  rect(42, 480, 996, canvas.height - 578, colors.paper);
  rect(42, 480, 996, 54, colors.band);
  text("Winning Bet", 80, 517, 32, colors.foreground, 700, "left", true);
  summary.forEach(([label, value], i) => {
    text(label, 82, 586 + i * 57, 32, colors.foreground, i === 3 ? 700 : 500, "left", true, 480);
    text(
      value,
      993,
      586 + i * 57,
      34,
      i === 3 ? colors.green : colors.foreground,
      i === 3 ? 800 : 600,
      "right",
      false,
      425,
    );
  });
  rect(42, 805, 996, 54, colors.band);
  text("Selections", 80, 842, 32, colors.foreground, 700, "left", true);
  let y = 884;
  legs.forEach(({ leg, teams, market, selection }, index) => {
    const height = rowHeights[index] ?? 0;
    text(
      leg.result === "won" ? "✓" : leg.result === "void" ? "–" : "•",
      82,
      y + 30,
      42,
      leg.result === "won" ? colors.green : colors.muted,
      800,
    );
    selection.forEach((line, i) =>
      text(line.trim(), 142, y + 30 + i * 46, 38, colors.foreground, 700, "left", true),
    );
    text(Number(leg.price).toFixed(2), 993, y + 30, 38, colors.foreground, 700, "right");
    let lineY = y + 30 + selection.length * 46;
    teams.forEach((line) => {
      text(line.trim(), 82, lineY, 34, colors.foreground, 500, "left", true);
      lineY += 42;
    });
    market.forEach((line) => {
      text(line.trim(), 82, lineY, 28, colors.muted);
      lineY += 36;
    });
    const m = leg.matches;
    if (m?.home_score != null && m.away_score != null)
      text(`FT ${m.home_score}–${m.away_score}`, 993, lineY, 24, colors.muted, 600, "right");
    y += height;
    if (index < legs.length - 1) rect(82, y - 12, 911, 1, colors.band);
  });
  text(
    `Dau liliwekwa: ${ticketTime(b.placed_at)}`,
    540,
    canvas.height - 43,
    25,
    colors.light,
    500,
    "center",
    false,
    950,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Picha haipatikani."))),
      "image/png",
    ),
  );
}
