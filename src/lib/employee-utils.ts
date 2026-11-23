// Employee Utilities for Tenure and WIB Date Calculations
// Governing Rule: R-02 (no em dashes)

/**
 * Calculates human-readable tenure in Indonesian from join date.
 */
export function calculateTenure(joinedAt: Date | string | null): string {
  if (!joinedAt) return "Belum diatur";
  const join = typeof joinedAt === "string" ? new Date(joinedAt) : joinedAt;
  if (isNaN(join.getTime())) return "Belum diatur";

  const now = new Date();
  let years = now.getFullYear() - join.getFullYear();
  let months = now.getMonth() - join.getMonth();

  if (now.getDate() < join.getDate()) {
    months--;
  }

  if (months < 0) {
    years--;
    months += 12;
  }

  if (years < 0) return "Baru bergabung";
  if (years === 0 && months <= 0) return "< 1 bln";
  if (years === 0) return `${months} bln`;
  if (months === 0) return `${years} thn`;
  return `${years} thn ${months} bln`;
}

/**
 * Returns current year and month in WIB timezone (Asia/Jakarta).
 */
export function getCurrentWibMonth(): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).format(new Date()).split("-");

  return {
    year: parseInt(parts[0], 10),
    month: parseInt(parts[1], 10),
  };
}
