// ADMS Device Simulator Script
// Replays captured/fixture requests against the server to test push protocol without physical hardware.
// Usage: npx tsx scripts/simulate-device.ts [baseUrl] [sn]

import fs from "fs";
import path from "path";

const baseUrl = process.argv[2] || process.env.SIMULATOR_URL || "http://localhost:3000";
const deviceSn = process.argv[3] || process.env.SIMULATOR_SN || "TEST_DEVICE_001";

const fixturesDir = path.resolve(__dirname, "../tests/fixtures/adms");

async function runStep(name: string, fn: () => Promise<void>) {
  console.log(`\n======================================================`);
  console.log(`[SIMULATOR] Step: ${name}`);
  console.log(`======================================================`);
  try {
    await fn();
  } catch (error) {
    console.error(`[SIMULATOR ERROR] in step "${name}":`, error);
  }
}

async function main() {
  console.log(`Starting ADMS Device Simulator for SN: ${deviceSn}`);
  console.log(`Target Server URL: ${baseUrl}`);

  // Step 1: Handshake
  await runStep("Device Handshake (GET /iclock/cdata)", async () => {
    const handshakeUrl = `${baseUrl}/iclock/cdata?SN=${deviceSn}&options=all&pushver=2.4.1&language=83`;
    console.log(`-> GET ${handshakeUrl}`);
    const res = await fetch(handshakeUrl);
    const body = await res.text();
    console.log(`<- Status: ${res.status} ${res.statusText}`);
    console.log(`<- Content-Type: ${res.headers.get("content-type")}`);
    console.log(`<- Response Body:\n${body.trim()}`);
  });

  // Step 2: Upload ATTLOG Batch
  await runStep("Upload ATTLOG Batch (POST /iclock/cdata?table=ATTLOG)", async () => {
    const attlogFile = path.join(fixturesDir, "attlog_batch.txt");
    const attlogContent = fs.readFileSync(attlogFile, "utf-8");
    const uploadUrl = `${baseUrl}/iclock/cdata?SN=${deviceSn}&table=ATTLOG&Stamp=1001`;

    console.log(`-> POST ${uploadUrl}`);
    console.log(`-> Payload lines count: ${attlogContent.trim().split("\n").length}`);
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: attlogContent,
    });
    const body = await res.text();
    console.log(`<- Status: ${res.status} ${res.statusText}`);
    console.log(`<- Response Body: ${body.trim()}`);
  });

  // Step 3: Upload USERINFO
  await runStep("Upload USERINFO (POST /iclock/cdata?table=USERINFO)", async () => {
    const userinfoFile = path.join(fixturesDir, "userinfo.txt");
    const userinfoContent = fs.readFileSync(userinfoFile, "utf-8");
    const uploadUrl = `${baseUrl}/iclock/cdata?SN=${deviceSn}&table=USERINFO&Stamp=1002`;

    console.log(`-> POST ${uploadUrl}`);
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: userinfoContent,
    });
    const body = await res.text();
    console.log(`<- Status: ${res.status} ${res.statusText}`);
    console.log(`<- Response Body: ${body.trim()}`);
  });

  // Step 4: Upload Duplicates and Malformed Lines
  await runStep("Upload Duplicates & Corrupted Lines (POST /iclock/cdata)", async () => {
    const badFile = path.join(fixturesDir, "duplicate_and_bad_lines.txt");
    const badContent = fs.readFileSync(badFile, "utf-8");
    const uploadUrl = `${baseUrl}/iclock/cdata?SN=${deviceSn}&table=ATTLOG&Stamp=1003`;

    console.log(`-> POST ${uploadUrl}`);
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: badContent,
    });
    const body = await res.text();
    console.log(`<- Status: ${res.status} ${res.statusText}`);
    console.log(`<- Response Body: ${body.trim()}`);
  });

  // Step 5: Device Command Polling
  let receivedCommandId: string | null = null;
  await runStep("Poll Pending Commands (GET /iclock/getrequest)", async () => {
    const pollUrl = `${baseUrl}/iclock/getrequest?SN=${deviceSn}`;
    console.log(`-> GET ${pollUrl}`);
    const res = await fetch(pollUrl);
    const body = await res.text();
    console.log(`<- Status: ${res.status} ${res.statusText}`);
    console.log(`<- Response Body: ${body.trim()}`);

    // Parse command if present (e.g. C:cmdId:DATA USER)
    if (body.startsWith("C:")) {
      const parts = body.trim().split(":");
      if (parts.length >= 3) {
        receivedCommandId = parts[1];
        console.log(`[SIMULATOR] Received command ID: ${receivedCommandId}, Command: ${parts.slice(2).join(":")}`);
      }
    }
  });

  // Step 6: Report Command Result if command was received
  if (receivedCommandId) {
    await runStep("Report Command Execution Result (POST /iclock/devicecmd)", async () => {
      const cmdResultUrl = `${baseUrl}/iclock/devicecmd?SN=${deviceSn}`;
      const payload = `ID=${receivedCommandId}&Return=0&CMD=DATA USER`;
      console.log(`-> POST ${cmdResultUrl}`);
      console.log(`-> Body: ${payload}`);
      const res = await fetch(cmdResultUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: payload,
      });
      const body = await res.text();
      console.log(`<- Status: ${res.status} ${res.statusText}`);
      console.log(`<- Response Body: ${body.trim()}`);
    });
  }

  console.log("\n[SIMULATOR] Device simulation completed successfully.");
}

main().catch((err) => {
  console.error("[SIMULATOR FATAL ERROR]:", err);
  process.exit(1);
});
