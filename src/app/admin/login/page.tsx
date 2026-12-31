"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, Lock } from "lucide-react";
import { ToolNestLogo } from "@/components/Navbar";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/qr-print/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Invalid credentials.");
        setLoading(false);
        return;
      }
      router.push("/admin");
      router.refresh();
    } catch {
      setError("Could not reach local server.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#FCFCFC] via-[#FAF6EE] to-[#F6E4CC]/60 px-4 text-[#2A2A2A]">
      <div className="w-full max-w-md rounded-[24px] border border-[#2A2A2A]/10 bg-[#FCFCFC] p-7 sm:p-9">
        <div className="flex items-center justify-between">
          <ToolNestLogo />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6FAEC] px-3 py-1 text-xs font-semibold text-[#1D5C30]">
            <Lock className="h-3.5 w-3.5" />
            Shop Admin
          </span>
        </div>

        <h1 className="font-display mt-6 text-3xl font-extrabold tracking-[-0.02em]">
          Admin Login
        </h1>
        <p className="mt-1.5 text-xs text-[#2A2A2A]/65">
          Sign in with your shop Gmail and password to view QR Print orders.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
              Gmail / Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@gmail.com"
              className="mt-1.5 h-11 w-full rounded-full border border-[#2A2A2A]/15 bg-[#F6F0E4]/40 px-4 text-sm focus:border-[#39DA68] focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-[0.06em] text-[#2A2A2A]/75">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password..."
              className="mt-1.5 h-11 w-full rounded-full border border-[#2A2A2A]/15 bg-[#F6F0E4]/40 px-4 text-sm focus:border-[#39DA68] focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[14px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
            >
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="h-12 w-full rounded-full bg-[#39DA68] text-xs font-semibold uppercase tracking-[0.08em] text-[#142619] transition-colors hover:bg-[#2EC65A] disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
