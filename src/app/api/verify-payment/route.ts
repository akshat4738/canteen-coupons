import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthUser, supabaseAdmin } from "@/lib/supabaseAdmin";

interface OrderItem {
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
}

export async function POST(request: Request) {
  const auth = await getAuthUser(request);
  if (!auth) {
    return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  }

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
    await request.json();

  const isDemo = process.env.NEXT_PUBLIC_DEMO_PAYMENT === "true";

  if (!razorpay_order_id) {
    return NextResponse.json({ error: "Missing order ID" }, { status: 400 });
  }

  if (!isDemo) {
    if (!razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { error: "Missing payment verification fields" },
        { status: 400 }
      );
    }

    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return NextResponse.json(
        { error: "Invalid payment signature" },
        { status: 400 }
      );
    }
  }

  const paymentId = isDemo
    ? `demo_pay_${crypto.randomUUID().slice(0, 12)}`
    : razorpay_payment_id;

  const { data: updatedOrder } = await supabaseAdmin
    .from("orders")
    .update({
      payment_status: "paid",
      razorpay_payment_id: paymentId,
    })
    .eq("razorpay_order_id", razorpay_order_id)
    .eq("user_id", auth.user.id)
    .eq("payment_status", "pending")
    .select()
    .single();

  if (!updatedOrder) {
    const { data: existingOrder } = await supabaseAdmin
      .from("orders")
      .select("id, payment_status")
      .eq("razorpay_order_id", razorpay_order_id)
      .eq("user_id", auth.user.id)
      .single();

    if (existingOrder?.payment_status === "paid") {
      return NextResponse.json({ success: true, alreadyVerified: true });
    }
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const items = (updatedOrder.items as OrderItem[]) || [];
  const couponRows = items.map((item) => ({
    order_id: updatedOrder.id,
    user_id: auth.user.id,
    item_id: item.item_id,
    item_name: item.item_name,
    quantity: item.quantity,
    qr_token: crypto.randomUUID(),
    short_code: crypto.randomBytes(3).toString("hex").toUpperCase(),
    status: "active",
  }));

  const { data: coupons, error: couponError } = await supabaseAdmin
    .from("coupons")
    .insert(couponRows)
    .select();

  if (couponError) {
    return NextResponse.json(
      { error: "Payment succeeded but failed to generate coupons" },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true, coupons });
}