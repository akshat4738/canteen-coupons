"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

interface ItemRow {
  item_name: string;
  soldQty: number;
  redeemedQty: number;
  pendingQty: number;
}

interface ReportData {
  totalRevenue: number;
  totalOrders: number;
  activeCoupons: number;
  redeemedCoupons: number;
  itemBreakdown: ItemRow[];
}

export default function AdminReportsPage() {
  const router = useRouter();
  const [date, setDate] = useState("");
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadReport() {
      if (!date) {
        await Promise.resolve();
        if (active) setDate(new Date().toLocaleDateString("en-CA"));
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const start = new Date(`${date}T00:00:00`).toISOString();
      const end = new Date(`${date}T23:59:59.999`).toISOString();

      const res = await fetch(
        `/api/admin/reports?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`,
        { headers: { Authorization: `Bearer ${session.access_token}` } }
      );

      const data = await res.json();
      if (!active) return;

      if (!res.ok) {
        setError(data.error || "Failed to load report");
        setReport(null);
      } else {
        setError("");
        setReport(data);
      }
      setLoading(false);
    }

    loadReport();
    return () => {
      active = false;
    };
  }, [date, router]);

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white p-5 rounded-2xl border shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Daily Canteen Report
            </h1>
            <p className="text-sm text-gray-500">
              Sales & coupon redemption summary
            </p>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setLoading(true);
                setDate(e.target.value);
              }}
              className="px-3 py-1.5 border rounded-lg text-gray-900 text-sm"
            />
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-800"
            >
              Back to Admin
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl border border-red-200">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-center text-gray-500 py-10">Loading report...</p>
        ) : report ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-2xl border shadow-sm">
                <div className="text-xs text-gray-500">Revenue</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">
                  ₹{report.totalRevenue}
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border shadow-sm">
                <div className="text-xs text-gray-500">Paid Orders</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">
                  {report.totalOrders}
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border shadow-sm">
                <div className="text-xs text-gray-500">Redeemed</div>
                <div className="text-2xl font-bold text-green-600 mt-1">
                  {report.redeemedCoupons}
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border shadow-sm">
                <div className="text-xs text-gray-500">Pending Pickup</div>
                <div className="text-2xl font-bold text-orange-600 mt-1">
                  {report.activeCoupons}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 border-b text-gray-600">
                  <tr>
                    <th className="p-3.5 font-semibold">Item</th>
                    <th className="p-3.5 font-semibold">Sold</th>
                    <th className="p-3.5 font-semibold">Redeemed</th>
                    <th className="p-3.5 font-semibold">Pending</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {report.itemBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-500">
                        No paid orders for this date.
                      </td>
                    </tr>
                  ) : (
                    report.itemBreakdown.map((row) => (
                      <tr key={row.item_name}>
                        <td className="p-3.5 font-medium text-gray-900">
                          {row.item_name}
                        </td>
                        <td className="p-3.5 text-gray-700">{row.soldQty}</td>
                        <td className="p-3.5 text-green-700 font-medium">
                          {row.redeemedQty}
                        </td>
                        <td className="p-3.5 text-orange-600 font-medium">
                          {row.pendingQty}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}