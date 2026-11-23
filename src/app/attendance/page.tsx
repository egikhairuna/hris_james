import { Suspense } from "react";
import { getAttendanceRecordsData } from "./actions";
import { AttendanceLedger, AttendanceSkeleton } from "./AttendanceLedger";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface AttendancePageProps {
  searchParams: Promise<{
    from?: string;
    to?: string;
    date?: string;
    q?: string;
    search?: string;
    dept?: string;
    departmentId?: string;
    status?: string;
    page?: string;
  }>;
}

async function AttendanceContent({ searchParams }: AttendancePageProps) {
  const resolved = await searchParams;
  const initialData = await getAttendanceRecordsData({
    from: resolved?.from,
    to: resolved?.to,
    date: resolved?.date,
    departmentId: resolved?.dept || resolved?.departmentId,
    status: resolved?.status,
    search: resolved?.q || resolved?.search,
    page: resolved?.page ? parseInt(resolved.page, 10) : 1,
  });

  return <AttendanceLedger initialData={initialData} />;
}

export default function AttendancePage(props: AttendancePageProps) {
  return (
    <Suspense fallback={<AttendanceSkeleton />}>
      <AttendanceContent searchParams={props.searchParams} />
    </Suspense>
  );
}
