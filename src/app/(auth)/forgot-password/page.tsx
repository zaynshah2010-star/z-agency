import Link from "next/link";
import { ForgotPasswordForm } from "../auth-forms";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Reset your password" };

export default async function ForgotPasswordPage() {
  const { lang, t } = await getT();
  return (
    <>
      <h1 className="type-display text-[32px] text-chalk">{t("Reset your password")}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">{t("Enter the email you signed up with and we'll send you a link to choose a new password.")}</p>
      <div className="mt-8">
        <ForgotPasswordForm lang={lang} />
      </div>
      <p className="mt-8 text-sm text-mute">
        {t("Remembered it?")}{" "}
        <Link href="/sign-in" className="text-brass hover:underline">
          {t("Sign in")}
        </Link>
      </p>
    </>
  );
}
