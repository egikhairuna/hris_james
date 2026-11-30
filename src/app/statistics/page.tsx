import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { getDailyStatisticsData } from "./actions";
import { StatisticsView, StatisticsSkeleton } from "./StatisticsView";

export const dynamic = "force-dynamic";

interface StatisticsPageProps {
  searchParams: Promise<{ date?: string }>;
}

async function StatisticsContent({ searchParams }: StatisticsPageProps) {
  await connection();
  await requirePageSession();
  const resolvedParams = await searchParams;
  const data = await getDailyStatisticsData(resolvedParams?.date);
  return <StatisticsView initialData={data} />;
}

export default function StatisticsPage(props: StatisticsPageProps) {
  return (
    <Suspense fallback={<StatisticsSkeleton />}>
      <StatisticsContent searchParams={props.searchParams} />
    </Suspense>
  );
}
