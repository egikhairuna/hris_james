import http from "http";
import { spawn } from "child_process";

const child = spawn("cmd.exe", ["/c", "npx", "next", "start"], {
  stdio: "inherit",
});

function probe(urlPath) {
  return new Promise((resolve) => {
    http.get({ host: "127.0.0.1", port: 3000, path: urlPath }, (res) => {
      resolve(res.statusCode);
    }).on("error", (err) => {
      resolve("ERR: " + err.message);
    });
  });
}

async function main() {
  console.log("Waiting for Next.js to start on 127.0.0.1:3000...");
  await new Promise((r) => setTimeout(r, 6000));

  const routes = [
    "/",
    "/statistics",
    "/employees",
    "/employees/pending",
    "/schedules",
    "/attendance",
    "/reports",
    "/devices",
    "/settings"
  ];

  let allOk = true;
  for (const r of routes) {
    const code = await probe(r);
    console.log(`${r} -> Status ${code}`);
    if (code !== 200) allOk = false;
  }

  child.kill("SIGTERM");
  process.exit(allOk ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  child.kill("SIGTERM");
  process.exit(1);
});
