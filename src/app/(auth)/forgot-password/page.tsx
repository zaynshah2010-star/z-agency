import Link from "next/link";
import { ForgotPasswordForm } from "../auth-forms";

export const metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="type-display text-[32px] text-chalk">Reset your password</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">Enter the email you signed up with and we&apos;ll send you a link to choose a new password.</p>
      <div className="mt-8">
        <ForgotPasswordForm />
      </div>
      <p className="mt-8 text-sm text-mute">
        Remembered it?{" "}
        <Link href="/sign-in" className="text-brass hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
