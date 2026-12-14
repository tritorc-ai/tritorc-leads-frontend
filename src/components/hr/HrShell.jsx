"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { errorText, hrIsSignedIn, hrLogin, hrLogout, hrUser } from "@/lib/hrApi";

const NAV = [
  { href: "/hr-admin", label: "Dashboard", exact: true },
  { href: "/hr-admin/jobs", label: "Jobs" },
  { href: "/hr-admin/applicants", label: "Applicants" },
  { href: "/hr-admin/talent-pool", label: "Talent pool" },
  { href: "/hr-admin/templates", label: "Templates" },
  { href: "/hr-admin/emails", label: "Sent emails" },
  { href: "/hr-admin/settings", label: "Settings" },
];

function Login({ notice, onSuccess }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setLoading(true);
    setError("");
    try {
      await hrLogin(f.email, f.password);
      onSuccess();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <p className="text-center text-sm font-bold tracking-widest text-[#D6312F]">TRITORC</p>
        <h1 className="mb-6 text-center text-2xl font-black">HR admin</h1>
        {notice && !error && <p role="status" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>}
        <label className="sr-only" htmlFor="hr-email">Email</label>
        <input id="hr-email" name="email" type="email" placeholder="Email" autoComplete="username" required className="mb-3 w-full rounded-lg border px-4 py-3 caret-black" />
        <label className="sr-only" htmlFor="hr-password">Password</label>
        <input id="hr-password" name="password" type="password" placeholder="Password" autoComplete="current-password" required className="mb-4 w-full rounded-lg border px-4 py-3 caret-black" />
        {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
        <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D6312F] py-3 font-bold text-white hover:bg-[#b72826] disabled:opacity-60">
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}Log in
        </button>
      </form>
    </div>
  );
}

// Login gate and top bar around every HR screen.
export default function HrShell({ children }) {
  const pathname = usePathname();
  const [authed, setAuthed] = useState(null);
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setAuthed(hrIsSignedIn());
    setUser(hrUser());
    const expired = () => { setAuthed(false); setUser(null); setNotice("Your session ended. Please log in again."); };
    window.addEventListener("tritorc-hr-expired", expired);
    return () => window.removeEventListener("tritorc-hr-expired", expired);
  }, []);

  if (authed === null) return <div className="min-h-screen bg-gray-100" />;
  if (!authed) return <><Login notice={notice} onSuccess={() => { setNotice(""); setUser(hrUser()); setAuthed(true); }} /><Toaster /></>;

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <header className="sticky top-0 z-30 border-b bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 md:px-6">
          <Link href="/hr-admin" className="flex items-baseline gap-2">
            <span className="text-sm font-black tracking-widest text-[#D6312F]">TRITORC</span>
            <span className="hidden text-sm font-semibold text-gray-500 sm:inline">HR</span>
          </Link>
          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="HR sections">
            {NAV.map((item) => {
              const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
              return (
                <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold ${active ? "bg-red-50 text-[#D6312F]" : "text-gray-600 hover:bg-gray-100"}`}>
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-semibold">{user?.name || user?.email || "Signed in"}</p>
              <p className="text-xs text-gray-500">HR admin</p>
            </div>
            <button onClick={() => { hrLogout(); setUser(null); setAuthed(false); }} aria-label="Log out" title="Log out"
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#D6312F]"><LogOut className="h-5 w-5" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-6">{children}</main>
      <Toaster richColors position="top-right" />
    </div>
  );
}
