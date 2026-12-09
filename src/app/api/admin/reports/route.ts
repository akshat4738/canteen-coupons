import { NextResponse } from "next/server";
import { getAuthUser, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(request: Request) {
  const auth = await getAuthUser(request);
  if (!auth) {
    return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  }
  if (auth.profile.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const startParam = searchParams.get("start");
  const endParam = searchParams.get("end");

  const now = new Date();
  const defaultStart = new Date(now.setHours(0, 0, 0, 0)).toISOString();
  const defaultEnd = new Date(now.setHours(23, 59, 59, 999)).toISOString();

  const startIso =
    startParam && !isNaN(Date.parse(startParam)) ? startParam : defaultStart;
  const endIso =
    endParam && !isNaN(Date.parse(endParam)) ? endParam : defaultEnd;

  const [{ data: orders, error: ordersErr }, { data: coupons, error: couponsErr }] =
    await Promise.all([
      supabaseAdmin
        .from("orders")
        .select("id, total_amount, created_at")
        .eq("payment_status", "paid")
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      supabaseAdmin
        .from("coupons")
        .select("item_name, quantity, status")
        .gte("created_at", startIso)
        .lte("created_at", endIso),
    ]);

  if (ordersErr || couponsErr) {
    return NextResponse.json({ error: "Failed to load report" }, { status: 500 });
  }

  const totalRevenue = (orders || []).reduce((sum, o) => sum + o.total_amount, 0);
  const totalOrders = (orders || []).length;

  let activeCoupons = 0;
  let redeemedCoupons = 0;
  const byItem: Record<
    string,
    { item_name: string; soldQty: number; redeemedQty: number; pendingQty: number }
  > = {};

  for (const c of coupons || []) {
    if (!byItem[c.item_name]) {
      byItem[c.item_name] = {
        item_name: c.item_name,
        soldQty: 0,
        redeemedQty: 0,
        pendingQty: 0,
      };
    }

    byItem[c.item_name].soldQty += c.quantity;

    if (c.status === "redeemed") {
      redeemedCoupons += 1;
      byItem[c.item_name].redeemedQty += c.quantity;
    } else if (c.status === "active") {
      activeCoupons += 1;
      byItem[c.item_name].pendingQty += c.quantity;
    }
  }

  const itemBreakdown = Object.values(byItem).sort(
    (a, b) => b.soldQty - a.soldQty
  );

  return NextResponse.json({
    totalRevenue,
    totalOrders,
    activeCoupons,
    redeemedCoupons,
    itemBreakdown,
  });
}