"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, CheckCircle2, Clock, RefreshCw, Ticket } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

interface Coupon {
  id: string;
  item_name: string;
  quantity: number;
  qr_token: string;
  short_code: string;
  status: "active" | "redeemed" | "expired";
  redeemed_at: string | null;
  created_at: string;
}

export default function MyCouponsPage() {
  const router = useRouter();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"active" | "history">("active");
  const [userId, setUserId] = useState<string | null>(null);

  const fetchCoupons = useCallback(async (uid: string) => {
    const { data, error } = await supabase
      .from("coupons")
      .select("*")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });

    if (!error && data) {
      setCoupons(data as Coupon[]);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      setUserId(session.user.id);
      await fetchCoupons(session.user.id);
      setLoading(false);
    }

    init();
  }, [router, fetchCoupons]);

  async function handleRefresh() {
    if (!userId) return;
    setRefreshing(true);
    await fetchCoupons(userId);
    setRefreshing(false);
  }

  const activeCoupons = coupons.filter((c) => c.status === "active");
  const historyCoupons = coupons.filter((c) => c.status !== "active");
  const visibleCoupons = tab === "active" ? activeCoupons : historyCoupons;

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Header */}
        <div className="bg-white p-4 rounded-2xl border shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-gray-900">My Coupons</h1>
              <p className="text-xs text-gray-500">
                Show active QR codes at the canteen counter
              </p>
            </div>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-medium"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 bg-white p-1 rounded-xl border">
          <button
            onClick={() => setTab("active")}
            className={`py-2 rounded-lg text-sm font-semibold transition ${
              tab === "active"
                ? "bg-orange-600 text-white"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            Active ({activeCoupons.length})
          </button>
          <button
            onClick={() => setTab("history")}
            className={`py-2 rounded-lg text-sm font-semibold transition ${
              tab === "history"
                ? "bg-orange-600 text-white"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            Redeemed / Past ({historyCoupons.length})
          </button>
        </div>

        {/* Coupon Cards */}
        {loading ? (
          <p className="text-center text-gray-500 py-10">Loading coupons...</p>
        ) : visibleCoupons.length === 0 ? (
          <div className="bg-white rounded-2xl border p-8 text-center space-y-3">
            <Ticket className="w-10 h-10 text-gray-300 mx-auto" />
            <p className="text-gray-600 font-medium">
              {tab === "active"
                ? "No active coupons right now."
                : "No redeemed coupons yet."}
            </p>
            <Link
              href="/"
              className="inline-block px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl"
            >
              Order from Menu
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleCoupons.map((coupon) => (
              <div
                key={coupon.id}
                className="bg-white rounded-2xl border shadow-sm p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">
                      {coupon.quantity}x {coupon.item_name}
                    </h2>
                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      Bought {new Date(coupon.created_at).toLocaleString()}
                    </p>
                  </div>

                  {coupon.status === "active" ? (
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-800">
                      ACTIVE
                    </span>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-600 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {coupon.status.toUpperCase()}
                    </span>
                  )}
                </div>

                {coupon.status === "active" ? (
                  <div className="flex flex-col items-center bg-gray-50 rounded-xl p-4 border border-dashed">
                    <div className="bg-white p-3 rounded-xl shadow-sm">
                      <QRCodeSVG value={coupon.qr_token} size={170} />
                    </div>
                    <p className="text-xs text-gray-500 mt-3">
                      Counter Code (if camera fails)
                    </p>
                    <p className="text-xl font-mono font-bold tracking-widest text-gray-900">
                      {coupon.short_code}
                    </p>
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-xl p-3 text-sm text-gray-600 flex items-center justify-between">
                    <span>Code: {coupon.short_code}</span>
                    {coupon.redeemed_at && (
                      <span>
                        Redeemed{" "}
                        {new Date(coupon.redeemed_at).toLocaleTimeString()}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}