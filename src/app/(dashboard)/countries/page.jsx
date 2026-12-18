"use client";

import LegacyBridge from "@/components/LegacyBridge";
import CountryPerformance from "@/components/admin/CountryPerformance";

export default function ClassicCountries() {
  return (
    <LegacyBridge>
      <CountryPerformance />
    </LegacyBridge>
  );
}
