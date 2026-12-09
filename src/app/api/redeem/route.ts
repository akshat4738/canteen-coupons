import { NextResponse } from "next/server";
import { getAuthUser, supabaseAdmin } from "@/lib/supabaseAdmin";

export async function POST(request: Request) {
  const auth = await getAuthUser(request);
  if (!auth) {
    return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  }

  if (auth.profile.role !== "staff" && auth.profile.role !== "admin") {
    return NextResponse.json(
      { error: "Staff or Admin role required" },
      { status: 403 }
    );
  }

  const { code } = await request.json();
  const trimmed = String(code || "").trim();

  if (!trimmed) {
    return NextResponse.json(
      { valid: false, reason: "INVALID", message: "Enter or scan a coupon code" },
      { status: 400 }
    );
  }

  const isQrToken = trimmed.length > 10;

  // Atomic update: only succeeds if status is currently 'active'
  let updateQuery = supabaseAdmin
    .from("coupons")
    .update({
      status: "redeemed",
      redeemed_at: new Date().toISOString(),
      redeemed_by: auth.user.id,
    })
    .eq("status", "active");

  updateQuery = isQrToken
    ? updateQuery.eq("qr_token", trimmed)
    : updateQuery.eq("short_code", trimmed.toUpperCase());

  const { data: redeemedRows, error: updateError } = await updateQuery.select();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  const redeemed = redeemedRows?.[0];
  if (redeemed) {
    const { data: student } = await supabaseAdmin
      .from("profiles")
      .select("full_name, email")
      .eq("id", redeemed.user_id)
      .single();

    return NextResponse.json({
      valid: true,
      coupon: redeemed,
      student: student?.full_name || student?.email || "Student",
    });
  }

  // If not active, check why (already redeemed, expired, or invalid)
  let lookupQuery = supabaseAdmin.from("coupons").select("*");
  lookupQuery = isQrToken
    ? lookupQuery.eq("qr_token", trimmed)
    : lookupQuery.eq("short_code", trimmed.toUpperCase());

  const { data: existingRows } = await lookupQuery
    .order("created_at", { ascending: false })
    .limit(1);

  const existing = existingRows?.[0];

  if (!existing) {
    return NextResponse.json(
      { valid: false, reason: "INVALID", message: "Coupon not found" },
      { status: 404 }
    );
  }

  if (existing.status === "redeemed") {
    return NextResponse.json(
      {
        valid: false,
        reason: "ALREADY_REDEEMED",
        message: "Already redeemed!",
        coupon: existing,
      },
      { status: 409 }
    );
  }

  return NextResponse.json(
    {
      valid: false,
      reason: "EXPIRED",
      message: "Coupon expired",
      coupon: existing,
    },
    { status: 410 }
  );
}