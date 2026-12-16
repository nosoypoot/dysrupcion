const feed = "https://api2.luma.com/ics/get?entity=calendar&id=cal-4oj7LHjSUXLjSRY";

// Luma publishes UTC start times and folds long text across physical lines.
export function parseLuma(text: string) {
  const calendar = text.replace(/\r?\n[ \t]/g, "").trim();
  if (!calendar.startsWith("BEGIN:VCALENDAR") || !calendar.endsWith("END:VCALENDAR")) {
    throw new Error("Invalid calendar");
  }
  const events = [];
  for (const block of calendar.split("BEGIN:VEVENT").slice(1)) {
    const fields = new Map<string, string>();
    for (const line of block.split(/\r?\n/)) {
      if (line === "END:VEVENT") break;
      const colon = line.indexOf(":");
      if (colon < 1) continue;
      fields.set(line.slice(0, colon).split(";")[0], line.slice(colon + 1)
        .replace(/\\([nN,;\\])/g, (_, c) => /[nN]/.test(c) ? "\n" : c));
    }
    if (fields.get("STATUS") === "CANCELLED" || fields.get("CLASS") === "PRIVATE") continue;
    const title = fields.get("SUMMARY")?.trim();
    const start = fields.get("DTSTART") || "";
    const iso = start.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z");
    if (!title || iso === start || !Number.isFinite(Date.parse(iso))) continue;
    const location = fields.get("LOCATION") || "";
    const link = [fields.get("URL"), fields.get("DESCRIPTION"), location]
      .map(value => value?.match(/https:\/\/(?:luma\.com|lu\.ma)\/[^\s\\]+/i)?.[0]).find(Boolean);
    events.push({
      title, date: new Date(iso).toISOString(),
      location: /https?:\/\//i.test(location) ? "" : location.split(",")[0],
      source_url: link || "", source_platform: "Luma",
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export async function lumaEvents() {
  try {
    const response = await fetch(feed, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error("Calendar unavailable");
    const events = parseLuma(await response.text());
    return Response.json({ events }, { headers: {
      "Cache-Control": "public, max-age=60, s-maxage=900, stale-while-revalidate=3600",
    } });
  } catch {
    return Response.json({ error: "No pudimos cargar la agenda de Luma." },
      { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
