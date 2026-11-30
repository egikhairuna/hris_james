// Authentication and Role Authorization Guards
// Governing Rule: R-02 (no em dashes)

import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { auth } from "@/lib/auth";
import { UserRole } from "@prisma/client";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image?: string | null;
}

export interface AuthenticatedSession {
  user: AuthenticatedUser;
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
    token: string;
  };
}

export async function getCurrentSession(): Promise<AuthenticatedSession | null> {
  try {
    const reqHeaders = await headers();
    const sessionData = await auth.api.getSession({
      headers: reqHeaders,
    });

    if (!sessionData || !sessionData.user) {
      return null;
    }

    return {
      user: {
        id: sessionData.user.id,
        name: sessionData.user.name,
        email: sessionData.user.email,
        role: (sessionData.user.role as UserRole) || UserRole.VIEWER,
        image: sessionData.user.image,
      },
      session: {
        id: sessionData.session.id,
        userId: sessionData.session.userId,
        expiresAt: sessionData.session.expiresAt,
        token: sessionData.session.token,
      },
    };
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
}

export async function requireSession(): Promise<AuthenticatedSession> {
  const current = await getCurrentSession();
  if (!current) {
    throw new Error("UNAUTHORIZED: Sesi telah berakhir atau tidak valid. Silakan masuk kembali.");
  }
  return current;
}

export async function requireRole(...allowedRoles: UserRole[]): Promise<AuthenticatedSession> {
  const current = await requireSession();
  if (!allowedRoles.includes(current.user.role)) {
    throw new Error(`FORBIDDEN: Peran ${current.user.role} tidak memiliki hak akses untuk tindakan ini.`);
  }
  return current;
}

export async function requirePageSession(): Promise<AuthenticatedSession> {
  const current = await getCurrentSession();
  if (!current) {
    redirect("/login");
  }
  return current;
}
