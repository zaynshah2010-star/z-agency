import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { requireAdmin } from "@/lib/auth/admin";
import { getOwnerContext } from "@/lib/auth/context";
import { getSupabasePublicEnv } from "@/lib/env";

export const metadata = { title: "Super Admin", robots: { index: false } };
// Signed-in pages: always rendered per request, never built ahead of time.
export const dynamic = "force-dynamic";

/**
 * Super Admin. Barbershop accounts get a 404 here. Every page and action below also calls requireAdmin(),
 * and every query runs through a database function that checks the role again.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  if (!getSupabasePublicEnv()) redirect("/sign-in?setup=missing");
  const { user } = await requireAdmin();
  const { business, support } = await getOwnerContext();

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      <AdminSidebar email={user.email ?? ""} hasOwnShop={business !== null && !support} />
      <main className="min-w-0 px-5 pb-20 pt-8 sm:px-8 lg:px-12 lg:pt-12">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
