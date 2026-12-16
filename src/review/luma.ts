const feed = "https://api2.luma.com/ics/get?entity=calendar&id=cal-4oj7LHjSUXLjSRY";

function utcTime(value = "") {
  const iso = value.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, "$1-$2-$3T$4:$5:$6Z");
  return iso !== value && Number.isFinite(Date.parse(iso)) ? new Date(iso).toISOString() : undefined;
}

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
    const date = utcTime(fields.get("DTSTART"));
    const end = utcTime(fields.get("DTEND"));
    if (!title || !date) continue;
    const location = fields.get("LOCATION") || "";
    const link = [fields.get("URL"), fields.get("DESCRIPTION"), location]
      .map(value => value?.match(/https:\/\/(?:luma\.com|lu\.ma)\/[^\s\\]+/i)?.[0]).find(Boolean);
    events.push({
      title, date, end: end && end > date ? end : undefined,
      location: /https?:\/\//i.test(location) ? "" : location.split(",")[0],
      source_url: link || "", source_platform: "Luma",
    });
  }
  return events.sort((a, b) => a.date.localeCompare(b.date));
}

// This public event was created independently of the community calendar.
const posada = {
  title: "Posada Tech 2026 · Dysrupción",
  date: "2026-12-17T01:00:00.000Z", end: "2026-12-17T05:00:00.000Z",
  location: "Cuerno de Toro Taproom", source_url: "https://luma.com/vst8wyc5", source_platform: "Luma",
};

export function withIndependentEvents(events: ReturnType<typeof parseLuma>) {
  return events.some(event => event.source_url.split(/[?#]/)[0].replace(/\/$/, "").endsWith("/vst8wyc5"))
    ? events : [...events, posada];
}

export async function lumaEvents() {
  try {
    const response = await fetch(feed, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error("Calendar unavailable");
    const events = withIndependentEvents(parseLuma(await response.text()));
    return Response.json({ events }, { headers: {
      "Cache-Control": "public, max-age=60, s-maxage=900, stale-while-revalidate=3600",
    } });
  } catch {
    if (Date.now() < Date.parse(posada.end)) {
      return Response.json({ events: [posada] }, { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json({ error: "No pudimos cargar la agenda de Luma." },
      { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
