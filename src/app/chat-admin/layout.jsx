import ChatAdminShell from "@/components/chatadmin/ChatAdminShell";

// Internal area for the people who answer website chats: kept out of search engines and never linked from the public site.
export const metadata = {
  title: "Chat inbox · Tritorc",
  robots: { index: false, follow: false },
};

export default function ChatAdminLayout({ children }) {
  return (
    <div className="admin-root">
      <ChatAdminShell>{children}</ChatAdminShell>
    </div>
  );
}
