import { Suspense } from "react";
import { connection } from "next/server";
import { getSettingsData } from "./actions";
import { SettingsView } from "./SettingsView";
import { SettingsSkeleton } from "./SettingsSkeleton";

async function SettingsContent() {
  await connection();
  const data = await getSettingsData();

  return (
    <SettingsView
      initialSettings={data.settings}
      initialUsers={data.users}
      initialAuditLogs={data.auditLogs}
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
