import { NextResponse } from "next/server";
import { getAuthUser, supabaseAdmin } from "@/lib/supabaseAdmin";

async function requireAdmin(request: Request) {
  const auth = await getAuthUser(request);
  if (!auth) {
    return { error: NextResponse.json({ error: "Not logged in" }, { status: 401 }) };
  }
  if (auth.profile.role !== "admin") {
    return { error: NextResponse.json({ error: "Admin access required" }, { status: 403 }) };
  }
  return { auth };
}

export async function POST(request: Request) {
  const check = await requireAdmin(request);
  if (check.error) return check.error;

  const { name, price, category } = await request.json();
  const parsedPrice = Number(price);

  if (!name?.trim() || !Number.isInteger(parsedPrice) || parsedPrice <= 0) {
    return NextResponse.json(
      { error: "Valid item name and whole-rupee price (> 0) are required" },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("menu_items")
    .insert({
      name: name.trim(),
      price: parsedPrice,
      category: category?.trim() || "Snacks",
      is_available: true,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ item: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const check = await requireAdmin(request);
  if (check.error) return check.error;

  const { id, is_available } = await request.json();
  if (!id || typeof is_available !== "boolean") {
    return NextResponse.json({ error: "id and is_available required" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("menu_items")
    .update({ is_available })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ item: data });
}

export async function DELETE(request: Request) {
  const check = await requireAdmin(request);
  if (check.error) return check.error;

  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Item id is required" }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("menu_items").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}