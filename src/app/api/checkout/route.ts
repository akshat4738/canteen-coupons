import crypto from "crypto";
import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { getAuthUser, supabaseAdmin } from "@/lib/supabaseAdmin";

interface CartItemInput {
  itemId: string;
  quantity: number;
}

export async function POST(request: Request) {
  const auth = await getAuthUser(request);
  if (!auth) {
    return NextResponse.json({ error: "Please sign in first" }, { status: 401 });
  }

  const body = await request.json();
  const requestedItems: CartItemInput[] = Array.isArray(body?.items)
    ? body.items
    : [];

  if (requestedItems.length === 0) {
    return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
  }

  for (const item of requestedItems) {
    if (
      !item.itemId ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 50
    ) {
      return NextResponse.json({ error: "Invalid cart quantity" }, { status: 400 });
    }
  }

  const itemIds = requestedItems.map((i) => i.itemId);
  const { data: menuRows, error: menuError } = await supabaseAdmin
    .from("menu_items")
    .select("id, name, price, is_available")
    .in("id", itemIds);

  if (menuError || !menuRows) {
    return NextResponse.json({ error: "Failed to load menu" }, { status: 500 });
  }

  let totalAmount = 0;
  const verifiedItems: {
    item_id: string;
    item_name: string;
    price: number;
    quantity: number;
  }[] = [];

  for (const reqItem of requestedItems) {
    const dbItem = menuRows.find((m) => m.id === reqItem.itemId);
    if (!dbItem || !dbItem.is_available) {
      return NextResponse.json(
        { error: "An item in your cart is out of stock. Refresh the menu." },
        { status: 400 }
      );
    }
    totalAmount += dbItem.price * reqItem.quantity;
    verifiedItems.push({
      item_id: dbItem.id,
      item_name: dbItem.name,
      price: dbItem.price,
      quantity: reqItem.quantity,
    });
  }

  const isDemo = process.env.NEXT_PUBLIC_DEMO_PAYMENT === "true";

  if (isDemo) {
    const demoOrderId = `demo_order_${crypto.randomUUID().slice(0, 12)}`;
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .insert({
        user_id: auth.user.id,
        total_amount: totalAmount,
        payment_status: "pending",
        razorpay_order_id: demoOrderId,
        items: verifiedItems,
      })
      .select()
      .single();

    if (orderError || !order) {
      return NextResponse.json({ error: "Could not save order" }, { status: 500 });
    }

    return NextResponse.json({
      demoMode: true,
      orderId: order.id,
      razorpayOrderId: demoOrderId,
      amount: totalAmount * 100,
      currency: "INR",
    });
  }

  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.includes("xxxx")) {
    return NextResponse.json(
      { error: "Razorpay keys are not configured in .env.local" },
      { status: 500 }
    );
  }

  const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const rzpOrder = await razorpay.orders.create({
    amount: totalAmount * 100,
    currency: "INR",
    receipt: `canteen_${Date.now()}`,
  });

  const { data: order, error: orderError } = await supabaseAdmin
    .from("orders")
    .insert({
      user_id: auth.user.id,
      total_amount: totalAmount,
      payment_status: "pending",
      razorpay_order_id: rzpOrder.id,
      items: verifiedItems,
    })
    .select()
    .single();

  if (orderError || !order) {
    return NextResponse.json({ error: "Could not save order" }, { status: 500 });
  }

  return NextResponse.json({
    demoMode: false,
    orderId: order.id,
    razorpayOrderId: rzpOrder.id,
    amount: rzpOrder.amount,
    currency: rzpOrder.currency,
    keyId,
  });
}