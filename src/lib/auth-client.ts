import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();

export const { signIn, signOut, signUp, useSession, getSession } = authClient;

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "HR" | "VIEWER";
  image?: string | null;
}

export function useCurrentUser(): {
  user: SessionUser | null;
  role: "ADMIN" | "HR" | "VIEWER";
  isAdmin: boolean;
  canMutate: boolean;
  canExport: boolean;
  isPending: boolean;
} {
  const { data: session, isPending } = useSession();
  const rawUser = session?.user as (SessionUser & { role?: string }) | undefined;
  const role = (rawUser?.role as "ADMIN" | "HR" | "VIEWER") || "VIEWER";

  return {
    user: rawUser ? { ...rawUser, role } : null,
    role,
    isAdmin: role === "ADMIN",
    canMutate: role === "ADMIN" || role === "HR",
    canExport: role === "ADMIN" || role === "HR",
    isPending,
  };
}
