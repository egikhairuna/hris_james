import { describe, it, expect } from "vitest";
import { parseAttlogPayload, parseUserInfoPayload } from "@/server/adms/parser";
import { convertDeviceTimeToUtc, getBusinessDateStr } from "@/server/adms/date-utils";
import fs from "fs";
import path from "path";

const fixturesDir = path.resolve(__dirname, "fixtures/adms");

describe("ADMS ATTLOG Parser", () => {
  it("parses standard 7-line ATTLOG batch fixture correctly", () => {
    const fixture = fs.readFileSync(path.join(fixturesDir, "attlog_batch.txt"), "utf-8");
    const result = parseAttlogPayload(fixture);

    expect(result.errors).toHaveLength(0);
    expect(result.records).toHaveLength(7);

    // Verify first record
    const r0 = result.records[0];
    expect(r0.pin).toBe("22090011");
    expect(r0.punchTimeStr).toBe("2026-09-01 09:59:12");
    expect(r0.rawStatus).toBe(0);
    expect(r0.rawVerify).toBe(1);
    expect(r0.workcode).toBe("0");

    // Verify preservation of leading zeros on pin
    expect(result.records.some((r) => r.pin === "17120003")).toBe(true);
  });

  it("handles key=value formatted ATTLOG lines", () => {
    const payload = "PIN=22090011\tTime=2026-09-01 09:59:12\tStatus=0\tVerify=1\tWorkCode=0\n";
    const result = parseAttlogPayload(payload);

    expect(result.errors).toHaveLength(0);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].pin).toBe("22090011");
    expect(result.records[0].punchTimeStr).toBe("2026-09-01 09:59:12");
    expect(result.records[0].rawStatus).toBe(0);
    expect(result.records[0].rawVerify).toBe(1);
  });

  it("isolates malformed and corrupted lines into errors without failing the batch", () => {
    const fixture = fs.readFileSync(path.join(fixturesDir, "duplicate_and_bad_lines.txt"), "utf-8");
    const result = parseAttlogPayload(fixture);

    // fixture has 3 valid lines and 1 corrupted line + blank lines
    expect(result.records).toHaveLength(3);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].errorType).toBe("MALFORMED_LINE");
    expect(result.errors[0].rawLine).toContain("MALFORMED_CORRUPTED_LINE");
  });

  it("handles CRLF line endings and trailing whitespace safely", () => {
    const payload = "22090011\t2026-09-01 09:59:12\t0\t1\t0  \r\n\r\n22090011\t2026-09-01 18:02:45\t1\t1\t0\r\n";
    const result = parseAttlogPayload(payload);

    expect(result.errors).toHaveLength(0);
    expect(result.records).toHaveLength(2);
  });

  it("rejects invalid date timestamps into errors", () => {
    const payload = "22090011\tNOT_A_VALID_DATE\t0\t1\t0\n";
    const result = parseAttlogPayload(payload);

    expect(result.records).toHaveLength(0);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].errorType).toBe("INVALID_TIMESTAMP");
  });
});

describe("ADMS USERINFO Parser", () => {
  it("parses standard USERINFO fixture with key=value attributes", () => {
    const fixture = fs.readFileSync(path.join(fixturesDir, "userinfo.txt"), "utf-8");
    const result = parseUserInfoPayload(fixture);

    expect(result.errors).toHaveLength(0);
    expect(result.records).toHaveLength(3);

    expect(result.records[0].pin).toBe("22090011");
    expect(result.records[0].name).toBe("Marwan Sevanta");

    expect(result.records[1].pin).toBe("17120003");
    expect(result.records[1].name).toBe("Erry Ferdianto");

    expect(result.records[2].pin).toBe("22030010");
    expect(result.records[2].name).toBe("Alghifari Khairuna");
  });

  it("parses OPERLOG user format with USER prefix and skips FP biometric records", () => {
    const raw = [
      "USER PIN=1\tName=Alghifari Khairuna\tPri=14\tPasswd=\tCard=\tGrp=1",
      "USER PIN=2\tName=Marwan Sevanta\tPri=0\tPasswd=1234\tCard=\tGrp=1",
      "FP PIN=1\tFID=5\tSize=1200\tValid=1\tTMP=SsFTUzIxAAADgoIECAUHCc7QAAAbg2kBAAAAg68bLIIjAHwPxAD8AICNOQA8AHEPmwBVgvgPggBgALwPn4JmAHkPRQCuAPGNRwCQAPIPSACYgngPTQCsAKwPeoKsAHEPLgB3AO2NdgC7APUPBwDXggsO0ADYAE8OtYLxAHYPQQA/AFCNVwD9AFIPVQAAg1gPxwAFAb4Pp4IZAUgP5ADcASSNlgAaAeUPHgAmgzIPRAAoAQsP2oJDAV4PlgCBASONOA8rhzuPmg9ojXKPwfcreIKA7YqXgSOIEQNTgUCBkANXAuf7t/jNg0aAxYtOAS8HaoljhtcCzXtXfBl5VHzx+5ILS4RtfZr7UYRmft+PggLLlLOQgYCfFUCSMP/ebO7t8AFsBuZntQGDhPL7XvRIExbnqQfbVTHIsWfZ8ybOcPTxL6fLlJ9RjhvHKo6Q1/q6c3xCfKxp5C/uO9vn5z8sWh7LH/0WA+U5AoAdHEkEAGzEfXCJAaQGfWXCil0AgjwHgMINABcSgN/AwUnBOA/F1SMLf2J0wFEOxcI2BHXBwG/C/LoOA2U1j8JuVXcG/QeCNTl6oQQADToK4w8AwDt9UqxiZ4YBNUBtwMLJAGHQ9UI/PsAHxVpb8lx4DQBiWT9HWM5bBQB+XX0EeweCh2D9UQYAfWIDtMEJAH5jdwVohIkBl2h6XMCxbBCC+HyJwFl1j3fD8A8A8YWMagdiw+jDFADxi4OUfmHpwZbAxAgATJh5Q1qVCgCRmjhVT7oTAQOdl8QEWnHl/sL9xMILxYqd9sH/iHLCCcV1qPbBwsLAfgvFfah2R0Q+BgBKa22AQggAd7FwwAXEZEIFACq2YIzOAHo18f5KQEIKxXO+8nTCZ/8LAL699M1hQhQA/c5JwGpCdcLAwnzBtwkDP9WDhHnABMXU2os5FQEC3ZOzwcDMwIGIcMMMxbLu/8PCgoOCB8W684s0LAMAsvOxwQaCPv1QwP7G0QEAfKHCi8CMwQTCiwfCBABR/1dIBBPVAFBZCBCLxmKeQKkEEMIEfWUHEw0GV4yUFRHBEahHb2/Bk8OABMHBeQgQpxXtIDg0CpKeGVfErMJgBRM2GP36GwgQYBxPRMPEw8XIBdXpH6UvCBCsHz0Bw8ZMysEEENwp6P7+lBAAU8nDwwTDwX3C/8TFwcMBwsJAwsLFxlJCxQtAgwEAC0VSAA==",
      "USER PIN=3\tName=Mega Wastukencana\tPri=0\tPasswd=1234\tCard=\tGrp=1",
    ].join("\n");

    const result = parseUserInfoPayload(raw);
    expect(result.errors).toHaveLength(0);
    expect(result.records).toHaveLength(3);
    expect(result.records[0].pin).toBe("1");
    expect(result.records[0].name).toBe("Alghifari Khairuna");
    expect(result.records[1].pin).toBe("2");
    expect(result.records[1].name).toBe("Marwan Sevanta");
    expect(result.records[2].pin).toBe("3");
    expect(result.records[2].name).toBe("Mega Wastukencana");
  });
});

describe("ADMS Date and Timezone Utilities", () => {
  it("converts Asia/Jakarta (WIB, UTC+7) device timestamp to exact UTC date", () => {
    const utcDate = convertDeviceTimeToUtc("2026-09-01 09:59:12", "Asia/Jakarta");
    expect(utcDate.toISOString()).toBe("2026-09-01T02:59:12.000Z");
  });

  it("formats UTC date back to correct Asia/Jakarta business date", () => {
    const utcDate = new Date("2026-09-01T02:59:12.000Z");
    const dateStr = getBusinessDateStr(utcDate, "Asia/Jakarta");
    expect(dateStr).toBe("2026-09-01");
  });

  it("handles midnight boundary correctly in Asia/Jakarta", () => {
    // 01:00 in WIB is 18:00 previous day in UTC
    const utcDate = convertDeviceTimeToUtc("2026-09-02 01:30:00", "Asia/Jakarta");
    expect(utcDate.toISOString()).toBe("2026-09-01T18:30:00.000Z");

    const dateStr = getBusinessDateStr(utcDate, "Asia/Jakarta");
    expect(dateStr).toBe("2026-09-02");
  });
});
