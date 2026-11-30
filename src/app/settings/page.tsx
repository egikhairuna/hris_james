import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { getSettingsData } from "./actions";
import { SettingsView } from "./SettingsView";
import { SettingsSkeleton } from "./SettingsSkeleton";

export const dynamic = "force-dynamic";

async function SettingsContent() {
  await connection();
  await requirePageSession();
  const data = await getSettingsData();

  return (
    <SettingsView
      initialSettings={data.settings}
      initialUsers={data.users}
      initialDepartments={data.departments}
      initialAuditLogs={data.auditLogs}
      initialHolidays={data.holidays}
      initialError={data.error}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
