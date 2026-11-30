// Setup Page: Only accessible when zero users exist in the database
// Governing Rule: R-02 (no em dashes)

import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { redirect, unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { SetupForm } from "./SetupForm";

export const dynamic = "force-dynamic";

async function SetupContent() {
  await connection();
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      redirect("/login");
    }
  } catch (err) {
    unstable_rethrow(err);
    // If DB is unreachable, allow rendering setup form to report error on submit
  }

  return <SetupForm />;
}

function SetupSkeleton() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--background)]">
      <div className="w-full max-w-md p-8 rounded-xl border border-[var(--border)] bg-[var(--card-bg)] shadow-sm animate-pulse">
        <div className="h-8 bg-zinc-700/30 rounded w-1/2 mb-4" />
        <div className="h-4 bg-zinc-700/20 rounded w-3/4 mb-8" />
        <div className="h-10 bg-zinc-700/20 rounded mb-4" />
        <div className="h-10 bg-zinc-700/20 rounded mb-4" />
        <div className="h-10 bg-zinc-700/20 rounded mb-6" />
        <div className="h-10 bg-zinc-700/40 rounded" />
      </div>
    </div>
  );
}

export default function SetupPage() {
  return (
    <Suspense fallback={<SetupSkeleton />}>
      <SetupContent />
    </Suspense>
  );
}
