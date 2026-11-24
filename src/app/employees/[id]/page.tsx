import { Suspense } from "react";
import { connection } from "next/server";
import { getEmployeeDetail } from "../actions";
import { getCurrentWibMonth } from "@/lib/employee-utils";
import { EmployeeDetailView, EmployeeDetailSkeleton } from "./EmployeeDetailView";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

export const dynamic = "force-dynamic";

interface EmployeeDetailPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ m?: string; year?: string; month?: string }>;
}

async function EmployeeDetailContent({ params, searchParams }: EmployeeDetailPageProps) {
  await connection();
  const resolvedParams = await params;
  const resolvedQuery = await searchParams;

  const currentWib = getCurrentWibMonth();
  let year = currentWib.year;
  let month = currentWib.month;

  if (resolvedQuery?.m && /^\d{4}-\d{2}$/.test(resolvedQuery.m)) {
    const [y, mo] = resolvedQuery.m.split("-").map((v) => parseInt(v, 10));
    if (y > 1970 && mo >= 1 && mo <= 12) {
      year = y;
      month = mo;
    }
  } else if (resolvedQuery?.year && resolvedQuery?.month) {
    const y = parseInt(resolvedQuery.year, 10);
    const mo = parseInt(resolvedQuery.month, 10);
    if (y > 1970 && mo >= 1 && mo <= 12) {
      year = y;
      month = mo;
    }
  }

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
