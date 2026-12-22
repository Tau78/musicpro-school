/** Ora locale Europe/Rome su un giorno `YYYY-MM-DD` → ISO UTC. */
export function romeLocalWallClockToUtcIso(
  date: string,
  hour: number,
  minute: number,
): string {
  const [year, month, day] = date.split("-").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    timeZoneName: "shortOffset",
  });

  const parts = formatter.formatToParts(new Date(guess));
  const offsetPart = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";

  const match = offsetPart.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  let offsetMinutes = 0;

  if (match) {
    const sign = match[1] === "+" ? 1 : -1;
    const hours = Number(match[2]);
    const minutes = Number(match[3] ?? 0);
    offsetMinutes = sign * (hours * 60 + minutes);
  }

  const utcMs = guess - offsetMinutes * 60_000;
  return new Date(utcMs).toISOString();
}