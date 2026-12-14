import HrShell from "@/components/hr/HrShell";

// Internal HR area: kept out of search engines and never linked from the public site.
export const metadata = {
  title: "HR admin · Tritorc",
  robots: { index: false, follow: false },
};

export default function HrLayout({ children }) {
  return (
    <div className="admin-root">
      <HrShell>{children}</HrShell>
    </div>
  );
}
