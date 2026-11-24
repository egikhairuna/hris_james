import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { AdmsIngestService } from "@/server/adms/ingest";

describe("Live User Sync Ingestion", () => {
  it("ingests the real OPERLOG payload and updates employee names", async () => {
    const rawReq = await prisma.deviceRawRequest.findFirst({
      where: {
        path: "/iclock/cdata",
        rawBody: { contains: "Alghifari Khairuna" },
      },
      orderBy: { receivedAt: "desc" },
    });

    expect(rawReq).toBeDefined();
    expect(rawReq?.rawBody).toBeDefined();

    if (rawReq?.rawBody && rawReq.sn) {
      const result = await AdmsIngestService.ingestUserInfo(rawReq.sn, rawReq.rawBody);
      console.log("Sync result:", result);
    }

    const employees = await prisma.employee.findMany({
      orderBy: { pin: "asc" },
      select: { pin: true, name: true, status: true },
    });

    console.log("Current employees in DB:", employees);

    // Expect PIN 1 to be Alghifari Khairuna and PIN 2 to be Marwan Sevanta
    const emp1 = employees.find((e) => e.pin === "1");
    const emp2 = employees.find((e) => e.pin === "2");
    const emp3 = employees.find((e) => e.pin === "3");

    expect(emp1?.name).toBe("Alghifari Khairuna");
    expect(emp2?.name).toBe("Marwan Sevanta");
    expect(emp3?.name).toBe("Mega Wastukencana");
    expect(employees.length).toBeGreaterThanOrEqual(19);
  });
});
