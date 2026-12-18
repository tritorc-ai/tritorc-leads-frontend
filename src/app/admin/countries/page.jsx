"use client";

import AdminShell from "@/components/admin/AdminShell";
import CountryPerformance from "@/components/admin/CountryPerformance";

export default function AdminCountries() {
  return (
    <AdminShell>
      <CountryPerformance />
    </AdminShell>
  );
}
