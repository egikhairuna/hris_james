import { Suspense } from "react";
import { getEmployeeDetail } from "../actions";
import { EmployeeDetailView, EmployeeDetailSkeleton } from "./EmployeeDetailView";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface EmployeeDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ year?: string; month?: string }>;
}

async function EmployeeDetailContent({ params, searchParams }: EmployeeDetailPageProps) {
  const resolvedParams = await params;
  const resolvedQuery = await searchParams;

  const year = resolvedQuery?.year ? parseInt(resolvedQuery.year, 10) : 2026;
  const month = resolvedQuery?.month ? parseInt(resolvedQuery.month, 10) : 9;

  const initialData = await getEmployeeDetail(resolvedParams.id, year, month);

  return <EmployeeDetailView initialData={initialData} employeeId={resolvedParams.id} />;
}

export default function EmployeeDetailPage(props: EmployeeDetailPageProps) {
  return (
    <Suspense fallback={<EmployeeDetailSkeleton />}>
      <EmployeeDetailContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
