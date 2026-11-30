import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { getAttendanceRecordsData } from "./actions";
import { AttendanceLedger, AttendanceSkeleton } from "./AttendanceLedger";

export const dynamic = "force-dynamic";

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
  await connection();
  await requirePageSession();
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
