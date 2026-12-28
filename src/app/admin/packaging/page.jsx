"use client";

import { useContext } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { AdminContext } from "@/components/admin/context";
import { API_BASE } from "@/lib/api";
import { canEdit } from "@/lib/auth";

// Quote requests from the website's /tools/packaging and the catalogue of boxes, rules and stickers it uses.
// The page itself is public/packaging-admin-app.html, built from tools-src/packaging in the tritorc-website repo.
function PackagingFrame() {
  const { user } = useContext(AdminContext);
  return (
    <iframe
      src="/packaging-admin-app.html"
      title="Packaging"
      data-api={API_BASE}
      data-can-edit={String(canEdit(user?.role))}
      className="block h-[calc(100vh-57px)] w-full border-0"
    />
  );
}

export default function AdminPackaging() {
  return (
    <AdminShell wide>
      <PackagingFrame />
    </AdminShell>
  );
}
