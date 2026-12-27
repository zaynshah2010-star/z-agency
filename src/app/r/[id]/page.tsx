import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { qrSvg } from "@/lib/qr";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { readQr } from "@/lib/zatca/qr";
import { ReceiptActions } from "./receipt-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Receipt · فاتورة", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Doc = {
  uuid: string;
  kind: "invoice" | "credit";
  env: string;
  number: string;
  qr: string;
  total: number | string;
  vat: number | string;
  issued_at: string;
  payment_id: string | null;
  business_id: string;
};

const sar = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The customer's ZATCA receipt (simplified tax invoice), in Arabic and English. The link is random and unlisted. */
export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const db = getSupabaseAdmin();
  if (!db) notFound();
  const { data } = await db
    .from("zatca_documents")
    .select("uuid, kind, env, number, qr, total, vat, issued_at, payment_id, business_id")
    .eq("uuid", id)
    .maybeSingle();
  if (!data) notFound();
  const d = data as Doc;
  const [{ data: profile }, { data: pay }] = await Promise.all([
    db.from("zatca_profiles").select("legal_name, vat_number, street, building, district, city, postal_code").eq("business_id", d.business_id).maybeSingle(),
    d.payment_id ? db.from("payments").select("service_name").eq("id", d.payment_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const p = profile as { legal_name: string; vat_number: string; street: string; building: string; district: string; city: string; postal_code: string } | null;
  const total = Number(d.total);
  const vat = Number(d.vat);
  const fields = readQr(d.qr);
  const when = fields.get(3)?.toString("utf8") ?? d.issued_at;
  const svg = await qrSvg(d.qr);
  const credit = d.kind === "credit";
  const test = d.env !== "production";

  const Row = ({ ar, en, value }: { ar: string; en: string; value: string }) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-[#e9e6df] py-2.5 text-[14px]">
      <span className="text-[#6b675f]">
        {en} <span dir="rtl">· {ar}</span>
      </span>
      <span dir="ltr" className="tnum font-medium text-[#16140f]">
        {value}
      </span>
    </div>
  );

  return (
    <main className="min-h-dvh bg-[#f4f2ee] px-4 py-8 text-[#16140f]">
      <div className="mx-auto max-w-[420px] rounded-2xl bg-white p-6 shadow-sm">
        {test ? (
          <p className="mb-4 rounded-lg bg-[#fff3d6] px-3 py-2 text-center text-[13px] font-medium text-[#7a5200]">
            Test receipt, not a real tax invoice · <span dir="rtl">فاتورة تجريبية وليست فاتورة ضريبية</span>
          </p>
        ) : null}
        <h1 className="text-center text-[18px] font-semibold">
          <span dir="rtl" className="block">{credit ? "إشعار دائن" : "فاتورة ضريبية مبسطة"}</span>
          <span className="block text-[15px] font-normal text-[#6b675f]">{credit ? "Credit note" : "Simplified tax invoice"}</span>
        </h1>
        {p ? (
          <div className="mt-4 text-center text-[14px]">
            <p className="font-medium">{p.legal_name}</p>
            <p className="text-[#6b675f]">
              {p.building} {p.street}, {p.district}, {p.city} {p.postal_code}
            </p>
          </div>
        ) : null}
        <div className="mt-5">
          {p ? <Row en="VAT number" ar="الرقم الضريبي" value={p.vat_number} /> : null}
          <Row en="Number" ar="رقم الفاتورة" value={d.number} />
          <Row en="Date" ar="التاريخ" value={when.replace("T", " ")} />
          {pay ? <Row en="Service" ar="الخدمة" value={(pay as { service_name: string }).service_name} /> : null}
          <Row en="Before VAT" ar="المبلغ قبل الضريبة" value={`${sar(total - vat)} SAR`} />
          <Row en="VAT 15%" ar="ضريبة القيمة المضافة ١٥٪" value={`${sar(vat)} SAR`} />
          <div className="flex items-baseline justify-between gap-4 py-3 text-[16px] font-semibold">
            <span>
              {credit ? "Refunded" : "Total"} <span dir="rtl">· {credit ? "المسترد" : "الإجمالي"}</span>
            </span>
            <span dir="ltr" className="tnum">
              {sar(total)} SAR
            </span>
          </div>
        </div>
        {/* Our own server made this SVG from the ZATCA QR data; scanning it with ZATCA's VAT app shows the details. */}
        <div className="mx-auto mt-4 w-48 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-3 text-center text-[12px] text-[#8a867d]">Zagency{test ? " · TEST" : ""}</p>
        <ReceiptActions />
      </div>
    </main>
  );
}
