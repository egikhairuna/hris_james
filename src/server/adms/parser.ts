// ADMS Payload Parser
// Parses tab-separated text lines from ZKTeco ADMS push requests.
// Governing Rule: R-02 (no em dashes)

export interface ParsedPunch {
  pin: string;
  punchTimeStr: string; // "YYYY-MM-DD HH:MM:SS"
  rawStatus: number | null;
  rawVerify: number | null;
  workcode: string | null;
  rawLine: string;
}

export interface ParsedUserInfo {
  pin: string;
  name: string;
  card: string | null;
  rawLine: string;
}

export interface IngestParseError {
  rawLine: string;
  errorType: string;
  message: string;
}

export interface ParseResult<T> {
  records: T[];
  errors: IngestParseError[];
}

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}$/;

/**
 * Parses an ATTLOG raw payload body into typed ParsedPunch records.
 * Lines with malformed syntax are isolated into errors without failing the batch.
 */
export function parseAttlogPayload(rawBody: string | null | undefined): ParseResult<ParsedPunch> {
  const records: ParsedPunch[] = [];
  const errors: IngestParseError[] = [];

  if (!rawBody || !rawBody.trim()) {
    return { records, errors };
  }

  // Normalize CRLF to LF and split lines
  const lines = rawBody.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Ignore empty lines
    if (!trimmed) {
      continue;
    }

    // Split on tab first; fall back to multi-space if no tab
    let parts = trimmed.split("\t").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 1 && trimmed.includes(" ")) {
      // Possible space-separated line
      const spaceParts = trimmed.split(/\s+/);
      if (spaceParts.length >= 3) {
        // e.g. "PIN 2026-09-01 09:59:12 status verify"
        // recombine date and time
        const pin = spaceParts[0];
        const dateStr = `${spaceParts[1]} ${spaceParts[2]}`;
        if (DATE_REGEX.test(dateStr)) {
          parts = [pin, dateStr, ...spaceParts.slice(3)];
        }
      }
    }

    // Check if line is key=value style: e.g. "PIN=22090011\tTime=2026-09-01 09:59:12"
    let pin: string | null = null;
    let punchTimeStr: string | null = null;
    let rawStatus: number | null = null;
    let rawVerify: number | null = null;
    let workcode: string | null = null;

    if (parts.some((p) => p.includes("="))) {
      const kv: Record<string, string> = {};
      for (const part of parts) {
        const [k, ...v] = part.split("=");
        if (k && v.length > 0) {
          kv[k.trim().toUpperCase()] = v.join("=").trim();
        }
      }

      pin = kv["PIN"] || kv["USERID"] || null;
      punchTimeStr = kv["TIME"] || kv["CHECKTIME"] || null;
      rawStatus = kv["STATUS"] ? parseInt(kv["STATUS"], 10) : null;
      rawVerify = kv["VERIFY"] ? parseInt(kv["VERIFY"], 10) : null;
      workcode = kv["WORKCODE"] || null;
    } else {
      // Positional tab-separated columns
      // Col 0: PIN
      // Col 1: Timestamp ("YYYY-MM-DD HH:MM:SS")
      // Col 2: Status (0=CheckIn, 1=CheckOut, etc.)
      // Col 3: Verify (1=Fingerprint, 2=Password, 15=Face, etc.)
      // Col 4: WorkCode
      if (parts.length >= 2) {
        pin = parts[0];
        punchTimeStr = parts[1];
        rawStatus = parts[2] !== undefined ? parseInt(parts[2], 10) : null;
        rawVerify = parts[3] !== undefined ? parseInt(parts[3], 10) : null;
        workcode = parts[4] || null;
      }
    }

    // Validate extracted values
    if (!pin || !punchTimeStr) {
      errors.push({
        rawLine,
        errorType: "MALFORMED_LINE",
        message: "Baris tidak memiliki kolom PIN atau Waktu yang valid.",
      });
      continue;
    }

    // Validate timestamp pattern
    const normalizedTime = punchTimeStr.replace("T", " ");
    if (!DATE_REGEX.test(normalizedTime)) {
      errors.push({
        rawLine,
        errorType: "INVALID_TIMESTAMP",
        message: `Format waktu tidak sesuai (harus YYYY-MM-DD HH:MM:SS): ${punchTimeStr}`,
      });
      continue;
    }

    records.push({
      pin,
      punchTimeStr: normalizedTime,
      rawStatus: isNaN(rawStatus as number) ? null : rawStatus,
      rawVerify: isNaN(rawVerify as number) ? null : rawVerify,
      workcode,
      rawLine,
    });
  }

  return { records, errors };
}

/**
 * Parses USERINFO / OPERLOG raw payload body into typed ParsedUserInfo records.
 */
export function parseUserInfoPayload(rawBody: string | null | undefined): ParseResult<ParsedUserInfo> {
  const records: ParsedUserInfo[] = [];
  const errors: IngestParseError[] = [];

  if (!rawBody || !rawBody.trim()) {
    return { records, errors };
  }

  const lines = rawBody.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      continue;
    }

    // Skip biometric and non-user records in OPERLOG (e.g. FP, FACE, BIOPHOTO, BIODATA)
    if (/^(FP|FACE|BIOPHOTO|BIODATA)\b/i.test(trimmed)) {
      continue;
    }

    // Strip leading "USER " prefix if present (e.g. "USER PIN=1\tName=...")
    const cleanLine = trimmed.replace(/^USER[\s\t]+/i, "");

    const parts = cleanLine.split("\t").map((p) => p.trim()).filter(Boolean);
    let pin: string | null = null;
    let name: string | null = null;
    let card: string | null = null;

    if (parts.some((p) => p.includes("="))) {
      const kv: Record<string, string> = {};
      for (const part of parts) {
        const [k, ...v] = part.split("=");
        if (k && v.length > 0) {
          kv[k.trim().toUpperCase()] = v.join("=").trim();
        }
      }

      pin = kv["PIN"] || kv["USER PIN"] || kv["USERID"] || kv["USER ID"] || null;
      name = kv["NAME"] || kv["USERNAME"] || null;
      card = kv["CARD"] || null;
    } else {
      // Positional: PIN, Name, Card ...
      if (parts.length >= 1) {
        pin = parts[0];
        name = parts[1] || null;
        card = parts[2] || null;
      }
    }

    if (!pin) {
      errors.push({
        rawLine,
        errorType: "MALFORMED_USERINFO",
        message: "Baris data pengguna tidak memiliki PIN.",
      });
      continue;
    }

    records.push({
      pin,
      name: name || `Karyawan ${pin}`,
      card,
      rawLine,
    });
  }

  return { records, errors };
}
