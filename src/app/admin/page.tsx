"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";

interface MenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  is_available: boolean;
}

const CATEGORIES = ["Breakfast", "Snacks", "Lunch", "Beverages"];

export default function AdminPage() {
  const router = useRouter();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("Snacks");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function loadMenu() {
    const { data, error: fetchError } = await supabase
      .from("menu_items")
      .select("*")
      .order("category", { ascending: true })
      .order("name", { ascending: true });

    if (!fetchError && data) setItems(data);
  }

  useEffect(() => {
    async function init() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .single();

      if (profile?.role !== "admin") {
        setAuthorized(false);
        setLoading(false);
        return;
      }

      setAuthorized(true);
      await loadMenu();
      setLoading(false);
    }

    init();
  }, [router]);

  async function getToken() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token;
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const token = await getToken();
    const res = await fetch("/api/admin/menu", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name, price: Number(price), category }),
    });

    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Failed to add item");
    } else {
      setName("");
      setPrice("");
      await loadMenu();
    }
    setSaving(false);
  }

  async function handleToggleStock(item: MenuItem) {
    const token = await getToken();
    const res = await fetch("/api/admin/menu", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ id: item.id, is_available: !item.is_available }),
    });

    if (res.ok) {
      setItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, is_available: !m.is_available } : m
        )
      );
    }
  }

  async function handleDelete(id: string) {
    const token = await getToken();
    const res = await fetch(`/api/admin/menu?id=${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.ok) {
      setItems((prev) => prev.filter((m) => m.id !== id));
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-600">
        Loading admin panel...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 text-center">
        <h1 className="text-xl font-bold text-red-600">Admin Access Required</h1>
        <p className="text-gray-600 mt-1 mb-4">
          Your account does not have the admin role.
        </p>
        <Link href="/" className="px-4 py-2 bg-orange-600 text-white rounded-lg">
          Go to Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-5 rounded-2xl shadow-sm border">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Canteen Admin — Menu
            </h1>
            <p className="text-sm text-gray-500">
              Add items or toggle stock in one tap
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/" className="text-orange-600 hover:underline font-medium">
              Student Menu
            </Link>
            <Link
              href="/staff/scan"
              className="text-orange-600 hover:underline font-medium"
            >
              Scanner
            </Link>
            <button
              onClick={handleSignOut}
              className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-lg"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Add Item Form */}
        <form
          onSubmit={handleAddItem}
          className="bg-white p-5 rounded-2xl shadow-sm border space-y-4"
        >
          <h2 className="text-lg font-semibold text-gray-900">Add New Item</h2>
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Item name (e.g. Vada Pav)"
              className="sm:col-span-2 px-3 py-2 border rounded-lg text-gray-900"
            />
            <input
              type="number"
              required
              min={1}
              step={1}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="Price (₹)"
              className="px-3 py-2 border rounded-lg text-gray-900"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 border rounded-lg text-gray-900 bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-semibold rounded-lg disabled:opacity-50"
          >
            {saving ? "Adding..." : "+ Add Item"}
          </button>
        </form>

        {/* Menu List */}
        <div className="bg-white rounded-2xl shadow-sm border divide-y">
          {items.length === 0 ? (
            <p className="p-6 text-center text-gray-500">No menu items yet.</p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-gray-900">{item.name}</div>
                  <div className="text-sm text-gray-500">
                    {item.category} • ₹{item.price}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggleStock(item)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
                      item.is_available
                        ? "bg-green-100 text-green-800 hover:bg-green-200"
                        : "bg-red-100 text-red-700 hover:bg-red-200"
                    }`}
                  >
                    {item.is_available ? "In Stock" : "Out of Stock"}
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="px-3 py-1.5 rounded-lg text-sm bg-gray-100 hover:bg-red-100 hover:text-red-700 text-gray-700"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}