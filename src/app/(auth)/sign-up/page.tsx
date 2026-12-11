import Link from "next/link";
import { SignUpForm } from "../auth-forms";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Create account" };

export default async function SignUpPage() {
  const { lang, t } = await getT();
  return (
    <>
      <h1 className="type-display text-[32px] text-chalk">{t("Create your account")}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-mute">{t("You'll add your shop's details, prices and hours next.")}</p>
      <div className="mt-8">
        <SignUpForm lang={lang} />
      </div>
      <p className="mt-8 text-sm text-mute">
        {t("Already have an account?")}{" "}
        <Link href="/sign-in" className="text-brass hover:underline">
          {t("Sign in")}
        </Link>
      </p>
    </>
  );
}
