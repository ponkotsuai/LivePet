import Link from "next/link";
import { requireAdminForRequest } from "@/lib/adminAuth";
import { AdminMonitorsClient } from "@/components/AdminMonitorsClient";

export const dynamic = "force-dynamic";

export default async function AdminMonitorsPage() {
  const context = await requireAdminForRequest();

  if (context.error) {
    return (
      <main className="min-h-screen bg-[#f4fbff] px-5 py-10 text-slate-950">
        <div className="mx-auto max-w-2xl rounded-[28px] border-4 border-[#202033] bg-white p-8 shadow-[10px_10px_0_rgba(32,32,51,0.18)]">
          <p className="text-sm font-black text-[#dc4774]">Admin Only</p>
          <h1 className="mt-3 text-3xl font-black">管理者画面を表示できません</h1>
          <p className="mt-4 text-lg font-bold text-slate-600">{context.error}</p>
          <p className="mt-3 leading-7 text-slate-500">
            この画面は `ADMIN_EMAILS` に登録されたアカウントだけが見られます。
            配信者やモニターには表示されません。
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex rounded-full border-2 border-[#202033] bg-[#dc4774] px-6 py-3 font-black text-white shadow-[4px_4px_0_rgba(32,32,51,0.22)]"
          >
            ログイン画面へ
          </Link>
        </div>
      </main>
    );
  }

  return <AdminMonitorsClient adminEmail={context.user?.email ?? ""} />;
}
