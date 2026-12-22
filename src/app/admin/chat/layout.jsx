"use client";

import AdminShell from "@/components/admin/AdminShell";
import ChatAdminShell from "@/components/chatadmin/ChatAdminShell";

// The chat inbox is a tab of the dashboard: the dashboard shell (login, top bar) around the chat shell (sign-in with
// the dashboard login, live queue). One layout for both screens so moving between them keeps the live connection.
export default function ChatLayout({ children }) {
  return (
    <AdminShell wide>
      <ChatAdminShell>{children}</ChatAdminShell>
    </AdminShell>
  );
}
