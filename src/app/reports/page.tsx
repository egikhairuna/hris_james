import { Suspense } from "react";
import { getReportsData } from "./actions";
import { ReportsView, ReportsSkeleton } from "./ReportsView";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface ReportsPageProps {
  searchParams: Promise<{
    startDate?: string;
    endDate?: string;
    departmentId?: string;
  }>;
}

async function ReportsContent({ searchParams }: ReportsPageProps) {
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
