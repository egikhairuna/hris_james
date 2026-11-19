import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { id } from "@/lib/i18n/id";

export const metadata: Metadata = {
  title: `${id.app.title} - ${id.app.description}`,
  description: id.app.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
