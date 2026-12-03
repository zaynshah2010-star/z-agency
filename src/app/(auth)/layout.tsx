import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col px-5 py-8 sm:px-8">
      <Link href="/" className="w-fit rounded-md">
        <Wordmark />
      </Link>
      <div className="flex flex-1 items-center justify-center py-12">
        <div className="w-full max-w-[380px]">{children}</div>
      </div>
    </main>
  );
}
