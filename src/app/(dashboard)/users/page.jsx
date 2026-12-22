"use client";
import { useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthContext } from "@/context/AuthContext";
import { ToastContainer, toast } from "react-toastify";
import api from "@/lib/axios"; // your axios instance
import RoleGuard from "@/components/RoleGuard";
import { KeyRound } from "lucide-react";


export default function UserPage() {
    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: "",
        role: "",
    });
    const [loading, setLoading] = useState(false);
    const [users, setUsers] = useState(null);
    const [target, setTarget] = useState(null); // user whose password is being changed
    const [newPassword, setNewPassword] = useState("");
    const [saving, setSaving] = useState(false);
    const { authenticated, role } = useContext(AuthContext);
    const router = useRouter();

    useEffect(() => {
        const allowedRoles = ["superadmin", "admin"];
        if (!authenticated || !allowedRoles.includes(role)) {
            router.push("/");
        }
    }, [authenticated, role, router]);


    const loadUsers = () =>
        api
            .get("/auth/users")
            .then((res) => setUsers(res.data.data || []))
            .catch(() => {
                setUsers([]);
                toast.error("Could not load users");
            });

    useEffect(() => {
        if (authenticated) loadUsers();
    }, [authenticated]);

    const changePassword = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.put(`/auth/users/${target.id}/password`, { password: newPassword });
            toast.success(`Password changed for ${target.name || target.email}`);
            setTarget(null);
            setNewPassword("");
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to change password");
        } finally {
            setSaving(false);
        }
    };

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const res = await api.post("/auth/register", formData);
            toast.success("User created successfully!");
            loadUsers();
            setFormData({ name: "", email: "", password: "", role: "" });
        } catch (error) {
            if (error.response) {
                toast.error(error.response.data.message || "Failed to create user");
            } else {
                toast.error("Network error. Please try again.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            <ToastContainer />
            <div className="max-w-lg mx-auto rounded-xl border bg-white p-6 shadow-sm">
                <h1 className="mb-4 text-2xl font-black text-gray-900">
                    Add New User
                </h1>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Name
                        </label>
                        <input
                            type="text"
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            required
                            className="w-full pl-2 pr-4 py-3 border border-gray-200 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50 transition-all"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Email
                        </label>
                        <input
                            type="email"
                            name="email"
                            value={formData.email}
                            onChange={handleChange}
                            required
                            className="w-full pl-2 pr-4 py-3 border border-gray-200 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50 transition-all"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Password
                        </label>
                        <input
                            type="password"
                            name="password"
                            value={formData.password}
                            onChange={handleChange}
                            required
                            className="w-full pl-2 pr-4 py-3 border border-gray-200 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50 transition-all"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Role
                        </label>
                        <select
                            name="role"
                            value={formData.role}
                            onChange={handleChange}
                            required
                            className="w-full pl-2 pr-4 py-3 border border-gray-200 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50 transition-all"
                        >
                            <option value="">Select Role</option>
                            <RoleGuard allowedRoles={["superadmin"]}>
                                <option value="superadmin">Super Admin</option>
                            </RoleGuard>
                            <RoleGuard allowedRoles={["superadmin", "admin"]}>
                                <option value="admin">Admin</option>
                                <option value="editor">Editor</option>
                                <option value="viewer">Viewer</option>
                            </RoleGuard>
                        </select>
                    </div>
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2 px-4 bg-[#D6312F] text-white rounded-lg shadow hover:bg-[#b72826] font-bold focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-[#D6312F]"
                    >
                        {loading ? "Creating..." : "Create User"}
                    </button>
                </form>
            </div>

            <div className="max-w-3xl mx-auto rounded-xl border bg-white shadow-sm">
                <h2 className="p-4 pb-2 text-lg font-bold text-gray-900">All users{users ? ` (${users.length})` : ""}</h2>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="border-y bg-gray-50 text-xs uppercase text-gray-500">
                            <tr>
                                <th className="px-3 py-2 text-left font-semibold">Name</th>
                                <th className="px-3 py-2 text-left font-semibold">Email</th>
                                <th className="px-3 py-2 text-left font-semibold">Role</th>
                                <th className="px-3 py-2 text-right font-semibold">Password</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {users === null && (
                                <tr><td colSpan={4} className="py-6 text-center text-gray-400">Loading…</td></tr>
                            )}
                            {users && users.length === 0 && (
                                <tr><td colSpan={4} className="py-6 text-center text-gray-400">No users</td></tr>
                            )}
                            {(users || []).map((u) => (
                                <tr key={u.id} className="hover:bg-red-50/40">
                                    <td className="px-3 py-2 font-medium">{u.name}</td>
                                    <td className="px-3 py-2">{u.email}</td>
                                    <td className="px-3 py-2 capitalize">{u.role}</td>
                                    <td className="px-3 py-2 text-right">
                                        {u.role === "superadmin" && role !== "superadmin" ? (
                                            <span className="text-xs text-gray-400">Super admin only</span>
                                        ) : (
                                            <button
                                                onClick={() => { setTarget(u); setNewPassword(""); }}
                                                className="inline-flex items-center gap-1 font-semibold text-[#D6312F] hover:underline"
                                            >
                                                <KeyRound className="h-4 w-4" /> Change
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {target && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setTarget(null)}>
                    <form onSubmit={changePassword} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-xl">
                        <h3 className="text-lg font-black">Change password</h3>
                        <p className="text-sm text-gray-500">{target.name} · {target.email}</p>
                        <input
                            type="password"
                            autoFocus
                            required
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="New password (min 8 characters)"
                            className="w-full rounded-lg border border-gray-200 px-3 py-2 focus:border-red-500 focus:ring-4 focus:ring-red-50"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setTarget(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold hover:bg-gray-50">Cancel</button>
                            <button type="submit" disabled={saving} className="rounded-lg bg-[#D6312F] px-4 py-2 text-sm font-bold text-white hover:bg-[#b72826] disabled:opacity-60">
                                {saving ? "Saving..." : "Save password"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
