"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, Calculator, ClipboardList, Globe, LayoutDashboard, Mail, Map, Menu, MessageCircle, Package, Settings,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { canEdit } from "@/lib/auth";

// The dashboard's pages, in groups. A new page goes into one of them.
const HOME = { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true };
const GROUPS = [
  {
    label: "Inbox",
    items: [
      { href: "/admin/leads", label: "Leads", hint: "From the ad campaigns", icon: Mail },
      { href: "/admin/enquiries", label: "Enquiries", hint: "From the website forms and chat", icon: Globe },
      { href: "/admin/chat", label: "Chat", hint: "Talk to website visitors", icon: MessageCircle, editorsOnly: true }, // viewers cannot answer chats
      { href: "/admin/questionnaires", label: "Questionnaires", hint: "Job details and drawings", icon: ClipboardList },
      { href: "/admin/packaging", label: "Packaging", hint: "Quote requests and the box catalogue", icon: Package },
    ],
  },
  {
    label: "Reports",
    items: [
      { href: "/admin/analytics", label: "Analytics", hint: "Trends and performance", icon: BarChart3 },
      { href: "/admin/map", label: "Map", hint: "Where leads come from", icon: Map },
    ],
  },
  {
    label: "Setup",
    items: [
      { href: "/admin/calculator-settings", label: "Calculators", hint: "Settings for the website calculators", icon: Calculator, editorsOnly: true },
      { href: "/admin/settings", label: "Settings", hint: "Reply mail templates", icon: Settings, editorsOnly: true }, // viewers cannot use the reply buttons
    ],
  },
];

const isActive = (item, pathname) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

const pagesFor = (role) =>
  GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => !item.editorsOnly || canEdit(role)) }))
    .filter((group) => group.items.length);

// `roomy` (the slide-out menu) has larger rows and a line on what each page is for.
function PageLink({ item, pathname, onGo, roomy = false }) {
  const active = isActive(item, pathname);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onGo}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#D6312F] ${
        roomy ? "min-h-11 py-2" : "h-9"
      } ${active ? "bg-red-50 text-[#D6312F]" : "text-gray-700 hover:bg-gray-100 hover:text-gray-900"}`}
    >
      <Icon className={`shrink-0 ${roomy ? "h-5 w-5" : "h-[18px] w-[18px]"} ${active ? "" : "text-gray-500"}`} aria-hidden="true" />
      <span className="min-w-0 leading-tight">
        {item.label}
        {roomy && item.hint && <span className={`block text-xs font-normal ${active ? "" : "text-gray-500"}`}>{item.hint}</span>}
      </span>
    </Link>
  );
}

function PageList({ role, pathname, onGo, roomy }) {
  return (
    <nav aria-label="Dashboard pages">
      <PageLink item={HOME} pathname={pathname} onGo={onGo} roomy={roomy} />
      {pagesFor(role).map((group) => (
        <section key={group.label} className="mt-5">
          <h2 className="px-3 pb-1.5 text-xs font-semibold text-gray-500">{group.label}</h2>
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <PageLink key={item.href} item={item} pathname={pathname} onGo={onGo} roomy={roomy} />
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}

// The list on the left, under the top bar. Always open on windows of 1024 px and wider.
export function AdminSidebar({ role }) {
  const pathname = usePathname();
  return (
    <aside className="sticky top-14 hidden h-[calc(100vh-3.5rem)] w-56 shrink-0 overflow-y-auto border-r bg-white px-3 py-4 lg:block">
      <PageList role={role} pathname={pathname} />
    </aside>
  );
}

// Phones and narrower windows: a button in the top bar that slides the same list out.
export function AdminMenuButton({ role }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const current = [HOME, ...pagesFor(role).flatMap((group) => group.items)].find((item) => isActive(item, pathname));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={`Menu, now on ${current?.label || "Dashboard"}`}
        className="flex h-11 min-w-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-100 focus-visible:outline-2 focus-visible:outline-[#D6312F] lg:hidden"
      >
        <Menu className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="truncate">{current?.label || "Menu"}</span>
      </SheetTrigger>
      <SheetContent side="left" className="w-[300px] gap-0 overflow-y-auto bg-white p-3 text-gray-900">
        <SheetHeader className="px-3 pb-2 pt-2 text-left">
          <SheetTitle>Dashboard</SheetTitle>
          <SheetDescription className="sr-only">All pages of the dashboard</SheetDescription>
        </SheetHeader>
        <PageList role={role} pathname={pathname} onGo={() => setOpen(false)} roomy />
      </SheetContent>
    </Sheet>
  );
}
