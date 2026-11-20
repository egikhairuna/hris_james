// Timezone and Date Utility for ADMS
// Converts device timestamps (without timezone) to UTC and extracts business dates.
// Governing Rule: R-02 (no em dashes)

/**
 * Converts a device timestamp string ("YYYY-MM-DD HH:MM:SS") into a UTC Date.
 * Uses the device's configured timezone (defaults to Asia/Jakarta, WIB, UTC+7).
 */
export function convertDeviceTimeToUtc(timeStr: string, timezone = "Asia/Jakarta"): Date {
  const [datePart, timePart] = timeStr.trim().split(/[ T]/);
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, min, sec] = timePart.split(":").map(Number);

  try {
    const testDate = new Date(Date.UTC(year, month - 1, day, hour, min, sec));
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "shortOffset",
    });

    const parts = formatter.formatToParts(testDate);
    const tzPart = parts.find((p) => p.type === "timeZoneName")?.value || "GMT+7";
    const match = tzPart.match(/GMT([+-])(\d+)(?::(\d+))?/);

    let offsetMinutes = 7 * 60; // Default WIB (+7)
    if (match) {
      const sign = match[1] === "-" ? -1 : 1;
      const hours = parseInt(match[2], 10);
      const minutes = match[3] ? parseInt(match[3], 10) : 0;
      offsetMinutes = sign * (hours * 60 + minutes);
    }

    const utcMillis = Date.UTC(year, month - 1, day, hour, min, sec) - offsetMinutes * 60 * 1000;
    return new Date(utcMillis);
  } catch {
    // Fallback: assume UTC+7
    const utcMillis = Date.UTC(year, month - 1, day, hour, min, sec) - 7 * 60 * 60 * 1000;
    return new Date(utcMillis);
  }
}

/**
 * Formats a UTC Date to a business date string ("YYYY-MM-DD") in the specified timezone.
 */
export function getBusinessDateStr(utcDate: Date, timezone = "Asia/Jakarta"): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(utcDate); // Returns YYYY-MM-DD
}
