import { Suspense } from "react";
import { getDailyStatisticsData } from "./actions";
import { StatisticsView, StatisticsSkeleton } from "./StatisticsView";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface StatisticsPageProps {
  searchParams: Promise<{ date?: string }>;
}

async function StatisticsContent({ searchParams }: StatisticsPageProps) {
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
