// Login Page Route
// Governing Rule: R-02 (no em dashes)

import { Suspense } from "react";
import { getCurrentSession } from "@/lib/auth-guard";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "./LoginForm";

interface LoginPageProps {
  searchParams: Promise<{
    callbackUrl?: string;
    setup?: string;
  }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  await connection();
  const session = await getCurrentSession();
  const params = await searchParams;

  if (session) {
    const dest = params.callbackUrl && params.callbackUrl.startsWith("/") ? params.callbackUrl : "/";
    redirect(dest);
  }

  return (
    <LoginForm
      callbackUrl={params.callbackUrl}
      setupSuccess={params.setup === "success"}
    />
  );
}

function LoginSkeleton() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--background)]">
      <div className="w-full max-w-md p-8 rounded-xl border border-[var(--border)] bg-[var(--card-bg)] shadow-sm animate-pulse">
        <div className="h-8 bg-zinc-700/30 rounded w-1/2 mb-4" />
        <div className="h-4 bg-zinc-700/20 rounded w-3/4 mb-8" />
        <div className="h-10 bg-zinc-700/20 rounded mb-4" />
        <div className="h-10 bg-zinc-700/20 rounded mb-6" />
        <div className="h-10 bg-zinc-700/40 rounded" />
      </div>
    </div>
  );
}

export default function LoginPage(props: LoginPageProps) {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <LoginContent searchParams={props.searchParams} />
    </Suspense>
  );
}
