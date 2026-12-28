"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { canEdit, getUser, isAuthenticated, logout } from "@/lib/auth";
import LoginForm from "./LoginForm";
import { AdminContext } from "./context";

const NAV = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/enquiries", label: "Enquiries" }, // website forms and chat leads (the Leads tab is the PPC campaign enquiries)
  { href: "/admin/map", label: "Map" },
  { href: "/admin/analytics", label: "Analytics" },
  { href: "/admin/questionnaires", label: "Questionnaires" },
  { href: "/admin/chat", label: "Chat", editorsOnly: true }, // the inbox for the website visitor chats; viewers cannot answer chats
  { href: "/admin/packaging", label: "Packaging" }, // quote requests from the website's packaging page, and its catalogue
  { href: "/admin/calculator-settings", label: "Calculators", editorsOnly: true }, // staff settings for the website calculators
  { href: "/admin/settings", label: "Settings", editorsOnly: true }, // the reply mail templates; viewers cannot use the reply buttons
];

// Login gate + top bar (navigation, user menu) around every dashboard screen.
export default function AdminShell({ children, wide = false }) {
  const pathname = usePathname();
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
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 md:px-6">
            <Link href="/admin" className="flex items-baseline gap-2">
              <span className="text-sm font-black tracking-widest text-[#D6312F]">TRITORC</span>
              <span className="hidden text-sm font-semibold text-gray-500 sm:inline">Leads</span>
            </Link>

            <nav className="flex items-center gap-1" aria-label="Dashboard sections">
              {NAV.filter((item) => !item.editorsOnly || canEdit(user?.role)).map((item) => {
                const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                      active ? "bg-red-50 text-[#D6312F]" : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              <div className="hidden text-right leading-tight sm:block">
                <p className="text-sm font-semibold">{user?.email || "Signed in"}</p>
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
                className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#D6312F]"
              >
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </div>
        </header>

        {wide ? <main>{children}</main> : <main className="mx-auto max-w-7xl px-4 py-6 md:px-6">{children}</main>}
      </div>
      <Toaster richColors position="top-right" />
    </AdminContext.Provider>
  );
}
