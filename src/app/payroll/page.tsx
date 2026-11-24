import { Suspense } from "react";
import { connection } from "next/server";
import { getPayrollData } from "./actions";
import { PayrollView, PayrollSkeleton } from "./PayrollView";
import { getCurrentWibMonth } from "@/lib/employee-utils";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface PayrollPageProps {
  searchParams: Promise<{
    employeeId?: string;
    year?: string;
    month?: string;
  }>;
}

async function PayrollContent({ searchParams }: PayrollPageProps) {
  await connection();
  const resolved = await searchParams;

  const currentWib = getCurrentWibMonth();
  let year = currentWib.year;
  let month = currentWib.month;

  if (resolved?.year && resolved?.month) {
    const y = parseInt(resolved.year, 10);
    const m = parseInt(resolved.month, 10);
    if (y > 1970 && m >= 1 && m <= 12) {
      year = y;
      month = m;
    }
  }

  const initialData = await getPayrollData({
    employeeId: resolved?.employeeId,
    year,
    month,
  });

  return <PayrollView initialData={initialData} />;
}

export default function PayrollPage(props: PayrollPageProps) {
  return (
    <Suspense fallback={<PayrollSkeleton />}>
      <PayrollContent searchParams={props.searchParams} />
    </Suspense>
  );
}
