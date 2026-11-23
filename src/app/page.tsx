import { Suspense } from "react";
import { getLiveBoardData } from "./actions/live";
import { LiveBoard, LiveBoardSkeleton } from "./LiveBoard";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

interface HomePageProps {
  searchParams: Promise<{ d?: string }>;
}

async function LiveBoardContainer({ searchParams }: HomePageProps) {
  const resolvedParams = await searchParams;
  const data = await getLiveBoardData(resolvedParams?.d);
  return <LiveBoard initialData={data} />;
}

export default function HomePage(props: HomePageProps) {
  return (
    <Suspense fallback={<LiveBoardSkeleton />}>
      <LiveBoardContainer searchParams={props.searchParams} />
    </Suspense>
  );
}
