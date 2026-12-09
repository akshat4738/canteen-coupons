"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LogOut,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Ticket,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  is_available: boolean;
}

declare global {
  interface Window {
    Razorpay: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, callback: () => void) => void;
    };
  }
}

const CATEGORIES = ["All", "Breakfast", "Snacks", "Lunch", "Beverages"];

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== "undefined" && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function StudentMenuPage() {
  const router = useRouter();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [demoOrder, setDemoOrder] = useState<{
    razorpayOrderId: string;
    amount: number;
  } | null>(null);

  useEffect(() => {
    async function loadData() {
      const [{ data: menuData }, { data: sessionData }] = await Promise.all([
        supabase
          .from("menu_items")
          .select("*")
          .eq("is_available", true)
          .order("category", { ascending: true })
          .order("name", { ascending: true }),
        supabase.auth.getSession(),
      ]);

      if (menuData) setItems(menuData);

      const session = sessionData.session;
      if (session?.user) {
        setUserEmail(session.user.email ?? null);
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", session.user.id)
          .single();
        setUserRole(profile?.role ?? "student");
      }

      setLoading(false);
    }

    loadData();
  }, []);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCategory =
        selectedCategory === "All" || item.category === selectedCategory;
      const matchesSearch = item.name
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [items, selectedCategory, search]);

  function updateQty(itemId: string, delta: number) {
    setCart((prev) => {
      const nextQty = (prev[itemId] || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: nextQty };
    });
  }

  const { totalItems, totalAmount } = useMemo(() => {
    let count = 0;
    let amount = 0;
    for (const [id, qty] of Object.entries(cart)) {
      const item = items.find((m) => m.id === id);
      if (item) {
        count += qty;
        amount += item.price * qty;
      }
    }
    return { totalItems: count, totalAmount: amount };
  }, [cart, items]);

  async function completeVerification(payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.push("/login");
      return;
    }

    const verifyRes = await fetch("/api/verify-payment", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(payload),
    });

    const verifyData = await verifyRes.json();
    if (!verifyRes.ok) {
      alert(verifyData.error || "Payment verification failed");
      setPaying(false);
      return;
    }

    setCart({});
    setDemoOrder(null);
    setPaying(false);
    router.push("/coupons");
  }

  async function handleCheckout() {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.push("/login");
      return;
    }

    setPaying(true);

    const cartPayload = Object.entries(cart).map(([itemId, quantity]) => ({
      itemId,
      quantity,
    }));

    const checkoutRes = await fetch("/api/checkout", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ items: cartPayload }),
    });

    const checkoutData = await checkoutRes.json();
    if (!checkoutRes.ok) {
      alert(checkoutData.error || "Could not start payment");
      setPaying(false);
      return;
    }

    if (checkoutData.demoMode) {
      setDemoOrder({
        razorpayOrderId: checkoutData.razorpayOrderId,
        amount: checkoutData.amount,
      });
      return;
    }

    const scriptLoaded = await loadRazorpayScript();
    if (!scriptLoaded) {
      alert("Could not load Razorpay checkout. Check your internet connection.");
      setPaying(false);
      return;
    }

    const rzp = new window.Razorpay({
      key: checkoutData.keyId,
      amount: checkoutData.amount,
      currency: checkoutData.currency,
      name: "College Canteen",
      description: "Food Coupons",
      order_id: checkoutData.razorpayOrderId,
      prefill: { email: userEmail ?? "" },
      theme: { color: "#ea580c" },
      modal: {
        ondismiss: () => setPaying(false),
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        await completeVerification(response);
      },
    });

    rzp.on("payment.failed", () => {
      alert("Payment failed. No coupon was generated.");
      setPaying(false);
    });

    rzp.open();
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setUserEmail(null);
    setUserRole(null);
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-28">
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-gray-900">
              College Canteen
            </h1>
            <p className="text-xs text-gray-500">
              {userEmail
                ? `Signed in as ${userEmail}`
                : "Order food & get QR coupons"}
            </p>
          </div>

          <div className="flex items-center gap-2 text-sm">
            {userRole === "admin" && (
              <Link
                href="/admin"
                className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium"
              >
                Admin
              </Link>
            )}
            {(userRole === "staff" || userRole === "admin") && (
              <Link
                href="/staff/scan"
                className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium"
              >
                Scan
              </Link>
            )}
            {userEmail ? (
              <>
                <Link
                  href="/coupons"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-100 text-orange-700 font-medium hover:bg-orange-200"
                >
                  <Ticket className="w-4 h-4" />
                  Coupons
                </Link>
                <button
                  onClick={handleSignOut}
                  title="Sign Out"
                  className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <Link
                href="/login"
                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-medium"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dosa, samosa, coffee..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition ${
                selectedCategory === cat
                  ? "bg-orange-600 text-white"
                  : "bg-white border text-gray-700 hover:bg-gray-100"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="text-center text-gray-500 py-10">Loading menu...</p>
        ) : filteredItems.length === 0 ? (
          <p className="text-center text-gray-500 py-10">
            No items match your filter.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredItems.map((item) => {
              const qty = cart[item.id] || 0;
              return (
                <div
                  key={item.id}
                  className="bg-white p-4 rounded-2xl border shadow-sm flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-medium text-orange-600 bg-orange-50 px-2 py-0.5 rounded-full">
                      {item.category}
                    </span>
                    <h2 className="font-semibold text-gray-900 mt-1">
                      {item.name}
                    </h2>
                    <p className="text-gray-700 font-bold mt-0.5">
                      ₹{item.price}
                    </p>
                  </div>

                  {qty === 0 ? (
                    <button
                      onClick={() => updateQty(item.id, 1)}
                      className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
                    >
                      Add
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 bg-orange-50 border border-orange-200 rounded-xl px-2 py-1">
                      <button
                        onClick={() => updateQty(item.id, -1)}
                        className="p-1 text-orange-700 hover:bg-orange-100 rounded-lg"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-bold text-orange-900 min-w-[20px] text-center">
                        {qty}
                      </span>
                      <button
                        onClick={() => updateQty(item.id, 1)}
                        className="p-1 text-orange-700 hover:bg-orange-100 rounded-lg"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {totalItems > 0 && (
        <div className="fixed bottom-4 left-0 right-0 px-4">
          <div className="max-w-3xl mx-auto bg-gray-900 text-white rounded-2xl p-4 shadow-xl flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShoppingBag className="w-6 h-6 text-orange-400" />
              <div>
                <div className="text-sm text-gray-300">
                  {totalItems} {totalItems === 1 ? "item" : "items"}
                </div>
                <div className="text-lg font-bold">₹{totalAmount}</div>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={paying}
              className="px-5 py-2.5 bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {paying ? "Processing..." : `Pay ₹${totalAmount}`}
            </button>
          </div>
        </div>
      )}

      {/* Demo Payment Modal (used when NEXT_PUBLIC_DEMO_PAYMENT=true) */}
      {demoOrder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-orange-600 bg-orange-50 inline-block px-2.5 py-1 rounded-full">
              Demo UPI Payment
            </div>
            <h2 className="text-xl font-bold text-gray-900">
              Pay ₹{demoOrder.amount / 100}
            </h2>
            <p className="text-sm text-gray-600">
              Demo mode is active (no PAN/KYC needed). Click below to simulate a
              successful UPI payment and generate your QR coupons.
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={() =>
                  completeVerification({
                    razorpay_order_id: demoOrder.razorpayOrderId,
                    razorpay_payment_id: "demo",
                    razorpay_signature: "demo",
                  })
                }
                className="w-full py-2.5 bg-green-600 hover:bg-green-700 text-white font-semibold rounded-xl"
              >
                Simulate Payment Success
              </button>
              <button
                onClick={() => {
                  setDemoOrder(null);
                  setPaying(false);
                }}
                className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-xl"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}