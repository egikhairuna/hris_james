import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { getReportsData } from "./actions";
import { ReportsView, ReportsSkeleton } from "./ReportsView";

export const dynamic = "force-dynamic";

interface ReportsPageProps {
  searchParams: Promise<{
    startDate?: string;
    endDate?: string;
    departmentId?: string;
  }>;
}

async function ReportsContent({ searchParams }: ReportsPageProps) {
  await connection();
  await requirePageSession();
  const resolved = await searchParams;
  const initialData = await getReportsData({
    startDate: resolved?.startDate,
    endDate: resolved?.endDate,
    departmentId: resolved?.departmentId,
  });

  return <ReportsView initialData={initialData} />;
}

export default function ReportsPage(props: ReportsPageProps) {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <ReportsContent searchParams={props.searchParams} />
    </Suspense>
  );
}
