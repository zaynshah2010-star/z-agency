import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ResetPasswordForm } from "../auth-forms";
import { getT } from "@/lib/i18n/server";

export const metadata = { title: "Choose a new password" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  // The reset link signs the person in (via /auth/callback) before sending them here.
  const { lang, t } = await getT();
  let signedIn = false;
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    signedIn = user !== null;
  } catch {
    signedIn = false;
  }

  return (
    <>
      <h1 className="type-display text-[32px] text-chalk">{t("Choose a new password")}</h1>
      {signedIn ? (
        <div className="mt-8">
          <ResetPasswordForm lang={lang} />
        </div>
      ) : (
        <>
          <p className="mt-2 text-[15px] leading-relaxed text-mute">
            {t("This reset link has expired or was opened in a different browser. Request a new one and open it in this browser.")}
          </p>
          <p className="mt-8 text-sm">
            <Link href="/forgot-password" className="text-brass hover:underline">
              {t("Send a new reset link")}
            </Link>
          </p>
        </>
      )}
    </>
  );
}
