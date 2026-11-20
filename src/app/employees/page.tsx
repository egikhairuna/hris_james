import { Suspense } from "react";
import { getEmployeesData } from "./actions";
import { EmployeeList, EmployeeListSkeleton } from "./EmployeeList";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface EmployeesPageProps {
  searchParams: Promise<{
    search?: string;
    departmentId?: string;
    status?: string;
    page?: string;
  }>;
}

async function EmployeesContent({ searchParams }: EmployeesPageProps) {
  const resolvedParams = await searchParams;
  const initialData = await getEmployeesData({
    search: resolvedParams?.search,
    departmentId: resolvedParams?.departmentId,
    status: resolvedParams?.status,
    page: resolvedParams?.page ? parseInt(resolvedParams.page, 10) : 1,
  });

  return <EmployeeList initialData={initialData} />;
}

export default function EmployeesPage(props: EmployeesPageProps) {
  return (
    <Suspense fallback={<EmployeeListSkeleton />}>
      <EmployeesContent searchParams={props.searchParams} />
    </Suspense>
  );
}
