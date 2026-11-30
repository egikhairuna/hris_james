import { Suspense } from "react";
import { connection } from "next/server";
import { UserRole } from "@prisma/client";
import { requirePageSession } from "@/lib/auth-guard";
import { id } from "@/lib/i18n/id";
import { getDevicesData, getRawRequests, getIngestErrors } from "./actions";
import { DeviceList } from "./DeviceList";
import { RawRequestViewer } from "./RawRequestViewer";
import { IngestErrorViewer } from "./IngestErrorViewer";

export const dynamic = "force-dynamic";

function DevicesLoadingSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label={id.states.loading}>
      <div className="h-10 bg-[var(--border)] rounded-md w-1/3"></div>
      <div className="h-32 bg-[var(--card-bg)] border border-[var(--border)] rounded-md"></div>
      <div className="h-48 bg-[var(--card-bg)] border border-[var(--border)] rounded-md"></div>
    </div>
  );
}

async function DevicesContent() {
  await connection();
  const session = await requirePageSession();
  const isAdmin = session.user.role === UserRole.ADMIN;
  const [
    { devices, pendingCount, error: devicesError },
    { rawRequests, error: rawError },
    { ingestErrors, error: ingestError },
  ] = await Promise.all([
    getDevicesData(),
    isAdmin ? getRawRequests(50) : Promise.resolve({ rawRequests: [], error: null }),
    isAdmin ? getIngestErrors(50) : Promise.resolve({ ingestErrors: [], error: null }),
  ]);

  const serializedDevices = devices.map((d) => ({
    id: d.id,
    sn: d.sn,
    name: d.name,
    status: d.status,
    timezone: d.timezone,
    lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null,
    lastIp: d.lastIp,
    firmware: d.firmware,
    pushver: d.pushver,
    _count: d._count,
  }));

  const serializedRawRequests = rawRequests.map((r) => ({
    id: r.id,
    sn: r.sn,
    method: r.method,
    path: r.path,
    query: r.query,
    headers: r.headers,
    rawBody: r.rawBody,
    sourceIp: r.sourceIp,
    receivedAt: r.receivedAt.toISOString(),
  }));

  const serializedIngestErrors = ingestErrors.map((e) => ({
    id: e.id,
    sn: e.sn,
    rawLine: e.rawLine,
    errorType: e.errorType,
    message: e.message,
    occurredAt: e.occurredAt.toISOString(),
  }));

  const availableSns = Array.from(
    new Set(
      devices
        .map((d) => d.sn)
        .concat(
          rawRequests
            .map((r) => r.sn)
            .filter((s): s is string => Boolean(s))
        )
    )
  );

  return (
    <div className="space-y-8">
      {(devicesError || rawError || ingestError) && (
        <div
          className="p-4 rounded-md border border-rose-300 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-sm"
          role="alert"
        >
          {devicesError || rawError || ingestError}
        </div>
      )}

      <section aria-labelledby="devices-heading" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="devices-heading"
            className="text-base font-semibold text-[var(--foreground)]"
          >
            Daftar Terminal Fingerprint
          </h2>
        </div>
        <DeviceList
          devices={serializedDevices}
          pendingCount={pendingCount}
        />
      </section>

      {isAdmin && (
        <>
          <section
            aria-labelledby="telemetry-heading"
            className="pt-4 border-t border-[var(--border)]"
          >
            <RawRequestViewer
              requests={serializedRawRequests}
              availableSns={availableSns}
            />
          </section>

          <section
            aria-labelledby="errors-heading"
            className="pt-4 border-t border-[var(--border)]"
          >
            <IngestErrorViewer errors={serializedIngestErrors} />
          </section>
        </>
      )}
    </div>
  );
}

export default function DevicesPage() {
  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[var(--border)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--foreground)] tracking-tight">
              {id.device.pageTitle}
            </h1>
            <p className="text-sm text-[var(--muted)] mt-0.5">
              {id.device.pageSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex px-2.5 py-1 text-xs font-semibold rounded bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">
              ADMS PUSH v1
            </span>
          </div>
        </div>
      </div>

      <Suspense fallback={<DevicesLoadingSkeleton />}>
        <DevicesContent />
      </Suspense>
    </div>
  );
}
