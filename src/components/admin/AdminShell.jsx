"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { getUser, isAuthenticated, logout } from "@/lib/auth";
import { AdminMenuButton, AdminSidebar } from "./AdminNav";
import LoginForm from "./LoginForm";
import { AdminContext } from "./context";

// Login gate, top bar (user menu) and the list of pages around every dashboard screen.
export default function AdminShell({ children, wide = false }) {
  const [authed, setAuthed] = useState(null); // null until the browser has been asked (avoids a server/client mismatch)
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setAuthed(isAuthenticated());
    setUser(getUser());
    const onExpired = () => {
      setAuthed(false);
      setUser(null);
      setNotice("Your session expired. Please log in again.");
    };
    window.addEventListener("tritorc-auth-expired", onExpired);
    return () => window.removeEventListener("tritorc-auth-expired", onExpired);
  }, []);

  const context = useMemo(() => ({ user, refreshKey: 0 }), [user]);

  if (authed === null) return <div className="min-h-screen bg-gray-100" />;

  if (!authed) {
    return (
      <>
        <LoginForm
          notice={notice}
          onSuccess={() => {
            setNotice("");
            setUser(getUser());
            setAuthed(true);
          }}
        />
        <Toaster />
      </>
    );
  }

  return (
    <AdminContext.Provider value={context}>
      <div className="min-h-screen bg-gray-50 text-gray-900">
        <header className="sticky top-0 z-30 border-b bg-white">
          <div className="flex h-14 items-center gap-2 px-4 md:px-6">
            <Link href="/admin" className="flex items-baseline gap-2">
              <span className="text-sm font-black tracking-widest text-[#D6312F]">TRITORC</span>
              <span className="hidden text-sm font-semibold text-gray-500 sm:inline">Leads</span>
            </Link>

            <AdminMenuButton role={user?.role} />

            <div className="ml-auto flex min-w-0 items-center gap-2">
              <div className="hidden min-w-0 text-right leading-tight sm:block">
                <p className="truncate text-sm font-semibold" title={user?.email}>{user?.email || "Signed in"}</p>
                {user?.role && <p className="text-xs capitalize text-gray-500">{user.role}</p>}
              </div>
              <button
                onClick={() => {
                  logout();
                  setUser(null);
                  setAuthed(false);
                }}
                aria-label="Log out"
                title="Log out"
                className="shrink-0 rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#D6312F]"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        <div className="flex">
          <AdminSidebar role={user?.role} />
          <main className="min-w-0 flex-1">{wide ? children : <div className="mx-auto max-w-7xl px-4 py-6 md:px-6">{children}</div>}</main>
        </div>
      </div>
      <Toaster richColors position="top-right" />
    </AdminContext.Provider>
  );
}
