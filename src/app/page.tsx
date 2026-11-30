import { Suspense } from "react";
import { connection } from "next/server";
import { requirePageSession } from "@/lib/auth-guard";
import { getLiveBoardData } from "./actions/live";
import { LiveBoard, LiveBoardSkeleton } from "./LiveBoard";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{ d?: string }>;
}

async function LiveBoardContainer({ searchParams }: HomePageProps) {
  await connection();
  await requirePageSession();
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
