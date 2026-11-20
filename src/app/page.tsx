import { Suspense } from "react";
import { getLiveBoardData } from "./actions/live";
import { LiveBoard, LiveBoardSkeleton } from "./LiveBoard";

// Page rendered with Next.js 16 Partial Prerendering (PPR)
// Governing Rule: R-02 (no em dashes)

async function LiveBoardContainer() {
  const data = await getLiveBoardData();
  return <LiveBoard initialData={data} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<LiveBoardSkeleton />}>
      <LiveBoardContainer />
    </Suspense>
  );
}
