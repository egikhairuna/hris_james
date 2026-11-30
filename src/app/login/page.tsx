// Login Page Route
// Governing Rule: R-02 (no em dashes)

import { Suspense } from "react";
import { getCurrentSession } from "@/lib/auth-guard";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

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
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#16325B]">
      <div className="w-full max-w-sm p-8 rounded-xl border border-white/15 bg-[#0E203B] shadow-2xl animate-pulse">
        <div className="h-10 bg-white/10 rounded w-3/4 mx-auto mb-4" />
        <div className="h-4 bg-white/10 rounded w-1/2 mx-auto mb-8" />
        <div className="h-10 bg-white/10 rounded mb-4" />
        <div className="h-10 bg-white/10 rounded mb-6" />
        <div className="h-10 bg-sky-400/40 rounded" />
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
