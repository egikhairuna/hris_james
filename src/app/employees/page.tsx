import { Suspense } from "react";
import { connection } from "next/server";
import { getEmployeesData } from "./actions";
import { EmployeeList, EmployeeListSkeleton } from "./EmployeeList";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface EmployeesPageProps {
  searchParams: Promise<{
    q?: string;
    search?: string;
    dept?: string;
    departmentId?: string;
    status?: string;
    tab?: string;
    page?: string;
    view?: string;
  }>;
}

async function EmployeesContent({ searchParams }: EmployeesPageProps) {
  await connection();
  const resolvedParams = await searchParams;
  const q = resolvedParams?.q || resolvedParams?.search || "";
  const dept = resolvedParams?.dept || resolvedParams?.departmentId || "ALL";
  const status = resolvedParams?.status || "ALL";
  const tab: "active" | "archived" = resolvedParams?.tab === "archived" ? "archived" : "active";
  const page = resolvedParams?.page ? parseInt(resolvedParams.page, 10) : 1;
  const initialView = resolvedParams?.view === "list" ? "list" : "grid";

  const initialData = await getEmployeesData({
    search: q,
    departmentId: dept,
    status,
    tab,
    page,
  });

  return (
    <EmployeeList
      initialData={initialData}
      initialView={initialView}
      initialQuery={{ q, dept, status, tab, page }}
    />
  );
}

export default function EmployeesPage(props: EmployeesPageProps) {
  return (
    <Suspense fallback={<EmployeeListSkeleton />}>
      <EmployeesContent searchParams={props.searchParams} />
    </Suspense>
  );
}
