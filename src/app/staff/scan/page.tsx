"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, CameraOff, CheckCircle2, XCircle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

interface ScanResult {
  valid: boolean;
  reason?: string;
  message?: string;
  student?: string;
  coupon?: {
    item_name: string;
    quantity: number;
    short_code: string;
    redeemed_at?: string;
  };
}

export default function StaffScanPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);

  const scannerRef = useRef<{ stop: () => Promise<void>; isScanning?: boolean } | null>(
    null
  );
  const busyRef = useRef(false);

  useEffect(() => {
    async function checkAccess() {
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

      if (profile?.role === "staff" || profile?.role === "admin") {
        setAuthorized(true);
      }
      setLoading(false);
    }

    checkAccess();

    return () => {
      if (scannerRef.current?.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [router]);

  const redeemCode = useCallback(async (code: string) => {
    if (!code.trim() || busyRef.current) return;
    busyRef.current = true;
    setSubmitting(true);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const res = await fetch("/api/redeem", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ code: code.trim() }),
    });

    const data = await res.json();
    setResult(data);
    setManualCode("");
    setSubmitting(false);

    // Brief cooldown so holding a QR in front of camera doesn't immediately double-trigger
    setTimeout(() => {
      busyRef.current = false;
    }, 2000);
  }, []);

  async function startCamera() {
    setCameraError("");
    setResult(null);

    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const html5Qr = new Html5Qrcode("qr-reader");
      scannerRef.current = html5Qr;

      await html5Qr.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (decodedText) => {
          redeemCode(decodedText);
        },
        () => {}
      );
      setScanning(true);
    } catch {
      setCameraError(
        "Camera unavailable or permission denied. Use the manual Counter Code box below."
      );
      setScanning(false);
    }
  }

  async function stopCamera() {
    if (scannerRef.current) {
      await scannerRef.current.stop().catch(() => {});
      setScanning(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    await redeemCode(manualCode);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-600">
        Loading scanner...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 p-4 text-center">
        <h1 className="text-xl font-bold text-red-600">Staff Access Required</h1>
        <p className="text-gray-600 mt-1 mb-4">
          Only canteen staff or admin accounts can redeem coupons.
        </p>
        <Link href="/" className="px-4 py-2 bg-orange-600 text-white rounded-lg">
          Back to Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6">
      <div className="max-w-lg mx-auto space-y-5">
        {/* Header */}
        <div className="bg-white p-4 rounded-2xl border shadow-sm flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              Counter QR Scanner
            </h1>
            <p className="text-xs text-gray-500">
              Scan student QR or type Counter Code
            </p>
          </div>
          <div className="flex gap-2 text-sm">
            <Link
              href="/admin"
              className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium"
            >
              Admin
            </Link>
            <Link
              href="/"
              className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 font-medium"
            >
              Menu
            </Link>
          </div>
        </div>

        {/* Result Banner */}
        {result && (
          <div
            className={`p-5 rounded-2xl border-2 shadow-sm space-y-2 ${
              result.valid
                ? "bg-green-50 border-green-500 text-green-900"
                : "bg-red-50 border-red-500 text-red-900"
            }`}
          >
            <div className="flex items-center gap-2 text-lg font-bold">
              {result.valid ? (
                <>
                  <CheckCircle2 className="w-6 h-6 text-green-600" />
                  VALID — SERVE ITEM
                </>
              ) : (
                <>
                  <XCircle className="w-6 h-6 text-red-600" />
                  {result.message || "INVALID COUPON"}
                </>
              )}
            </div>

            {result.coupon && (
              <div className="text-base font-semibold">
                {result.coupon.quantity}x {result.coupon.item_name} (Code:{" "}
                {result.coupon.short_code})
              </div>
            )}

            {result.valid && result.student && (
              <div className="text-sm opacity-80">Student: {result.student}</div>
            )}

            {!result.valid && result.coupon?.redeemed_at && (
              <div className="text-sm opacity-80">
                Previously redeemed at{" "}
                {new Date(result.coupon.redeemed_at).toLocaleTimeString()}
              </div>
            )}

            <button
              onClick={() => setResult(null)}
              className="mt-2 px-4 py-1.5 rounded-lg bg-white/80 hover:bg-white text-sm font-semibold border"
            >
              Clear
            </button>
          </div>
        )}

        {/* Camera Scanner */}
        <div className="bg-white p-5 rounded-2xl border shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Camera Scan</h2>
            {!scanning ? (
              <button
                onClick={startCamera}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold"
              >
                <Camera className="w-4 h-4" />
                Start Camera
              </button>
            ) : (
              <button
                onClick={stopCamera}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-800 hover:bg-gray-900 text-white text-sm font-semibold"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            )}
          </div>

          {cameraError && (
            <p className="text-sm text-amber-700 bg-amber-50 p-3 rounded-xl">
              {cameraError}
            </p>
          )}

          <div
            id="qr-reader"
            className="w-full rounded-xl overflow-hidden bg-gray-100"
          />
        </div>

        {/* Manual Short Code Fallback */}
        <form
          onSubmit={handleManualSubmit}
          className="bg-white p-5 rounded-2xl border shadow-sm space-y-3"
        >
          <h2 className="font-semibold text-gray-900">
            Manual Counter Code (Backup)
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value.toUpperCase())}
              placeholder="e.g. A4F92C"
              className="flex-1 px-3 py-2 border rounded-xl font-mono uppercase text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            <button
              type="submit"
              disabled={submitting || !manualCode.trim()}
              className="px-5 py-2 bg-gray-900 hover:bg-gray-800 text-white font-semibold rounded-xl disabled:opacity-50"
            >
              {submitting ? "Checking..." : "Redeem"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}