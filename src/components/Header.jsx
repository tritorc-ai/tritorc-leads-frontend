"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Plus, X } from "lucide-react";
import { logout } from "@/utils/auth";
import RoleGuard from "@/components/RoleGuard";
import PhoneInput from "react-phone-input-2";
import "react-phone-input-2/lib/style.css";
import { toast } from "react-toastify";
import api from "@/lib/axios"

const NAV = [
    { href: "/", label: "Dashboard", exact: true, roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/leads", label: "Leads", roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/map", label: "Map", roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/analytics", label: "Analytics", roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/forms", label: "Forms", roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/countries", label: "Countries", roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/questionnaires", label: "Questionnaires", roles: ["superadmin", "admin", "editor", "viewer"] },
    { href: "/calculator-settings", label: "Calculators", roles: ["superadmin", "admin", "editor"] },
    { href: "/users", label: "Users", roles: ["superadmin", "admin"] },
    { href: "/settings", label: "Settings", roles: ["superadmin", "admin", "editor"] },
];

export default function Header({ role }) {
    const pathname = usePathname();
    const [showAddModal, setShowAddModal] = useState(false);
    const [newLead, setNewLead] = useState({
        fullName: "",
        email: "",
        phone: "",
        countryCode: "",
        companyName: "",
        subject: "",
        message: "",
        preferredContact: "email",
        subscribeNewsletter: false,
        status: "new",
    });
    const [loading, setLoading] = useState(false);

    function handleLogout() {
        logout();
    }

    const handlePhoneChange = (value, data) => {
        const cleaned = `+${value.replace(/\D/g, "")}`;
        setNewLead((prev) => ({
            ...prev,
            countryCode: `+${data.dialCode}`,
            phone: cleaned,
        }));
    };

    const addNewLead = async () => {
        try {
            setLoading(true);
            const payload = {
                fullName: newLead.fullName,
                email: newLead.email,
                phone: newLead.phone,
                company: newLead.companyName,
                subject: newLead.subject,
                message: newLead.message,
                preferredContactMethod: newLead.preferredContact,
                subscribeNewsletter: newLead.subscribeNewsletter,
            };

            const res = await api.post("/contact", payload);

            if (!res.status === 201) {
                throw new Error("Failed to create lead");
            }

            toast.success("Lead created");

            // Reset form and close modal
            setNewLead({
                fullName: "",
                email: "",
                phone: "",
                countryCode: "",
                companyName: "",
                subject: "",
                message: "",
                preferredContact: "email",
                subscribeNewsletter: false,
                status: "new",
            });
            setShowAddModal(false);
        } catch (error) {
            toast.error("Error creating lead");
        } finally {
            setLoading(false);
        }
    };

    const navItems = NAV.filter((item) => item.roles.includes(role));

    return (
        <header className="sticky top-0 z-40 border-b border-gray-200 bg-white">
            <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 md:px-6">
                <Link href="/" className="flex items-baseline gap-2">
                    <span className="text-sm font-black tracking-widest text-[#D6312F]">TRITORC</span>
                    <span className="hidden text-sm font-semibold text-gray-500 sm:inline">Leads</span>
                </Link>

                <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Dashboard sections">
                    {navItems.map((item) => {
                        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? "page" : undefined}
                                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
                                    active ? "bg-red-50 text-[#D6312F]" : "text-gray-600 hover:bg-gray-100"
                                }`}
                            >
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                <div className="ml-auto flex items-center gap-2">
                    <RoleGuard allowedRoles={['superadmin', 'admin', 'editor']}>
                        <button
                            onClick={() => setShowAddModal(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#D6312F] px-3 text-sm font-bold text-white transition-colors hover:bg-[#b72826]"
                        >
                            <Plus size={16} />
                            <span className="hidden sm:inline">Add Lead</span>
                        </button>
                    </RoleGuard>
                    {role && <p className="hidden text-xs font-semibold capitalize text-gray-500 sm:block">{role}</p>}
                    <button
                        onClick={handleLogout}
                        aria-label="Sign out"
                        title="Sign out"
                        className="rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 hover:text-[#D6312F]"
                    >
                        <LogOut size={20} />
                    </button>
                </div>
            </div>

            {/* Add Lead Modal */}
            <RoleGuard allowedRoles={['superadmin', 'admin', 'editor']}>
                {showAddModal && (
                    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-100">
                        <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                            {/* Modal Header */}
                            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                                <h2 className="text-xl font-bold text-gray-900">Add New Lead</h2>
                                <button
                                    onClick={() => setShowAddModal(false)}
                                    className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            {/* Modal Content */}
                            <div className="p-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Full Name *
                                        </label>
                                        <input
                                            type="text"
                                            value={newLead.fullName}
                                            onChange={(e) =>
                                                setNewLead({ ...newLead, fullName: e.target.value })
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50"
                                            placeholder="Enter full name"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Company Name
                                        </label>
                                        <input
                                            type="text"
                                            value={newLead.companyName}
                                            onChange={(e) =>
                                                setNewLead({ ...newLead, companyName: e.target.value })
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50"
                                            placeholder="Enter company name"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Email Address *
                                        </label>
                                        <input
                                            type="email"
                                            value={newLead.email}
                                            onChange={(e) =>
                                                setNewLead({ ...newLead, email: e.target.value })
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50"
                                            placeholder="Enter email address"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Phone Number
                                        </label>
                                        <div className="flex space-x-2">
                                            <PhoneInput
                                                country={"us"}
                                                value={newLead.phone.replace("+", "")}
                                                onChange={handlePhoneChange}
                                                inputClass="!w-full !py-5 !text-base"
                                                buttonClass="!py-5"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Subject
                                        </label>
                                        <input
                                            type="text"
                                            value={newLead.subject}
                                            onChange={(e) =>
                                                setNewLead({ ...newLead, subject: e.target.value })
                                            }
                                            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50"
                                            placeholder="Enter subject"
                                        />
                                    </div>
                                </div>

                                <div className="mt-6">
                                    <label className="block text-sm font-medium text-gray-700 mb-2">
                                        Message
                                    </label>
                                    <textarea
                                        value={newLead.message}
                                        onChange={(e) =>
                                            setNewLead({ ...newLead, message: e.target.value })
                                        }
                                        rows={4}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:border-red-500 focus:ring-4 focus:ring-red-50"
                                        placeholder="Enter message"
                                    />
                                </div>

                                <div className="mt-6 flex items-center space-x-6">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-2">
                                            Preferred Contact
                                        </label>
                                        <div className="flex space-x-4">
                                            <label className="flex items-center">
                                                <input
                                                    type="radio"
                                                    name="preferredContact"
                                                    value="email"
                                                    checked={newLead.preferredContact === "email"}
                                                    onChange={(e) =>
                                                        setNewLead({
                                                            ...newLead,
                                                            preferredContact: e.target.value,
                                                        })
                                                    }
                                                    className="mr-2"
                                                />
                                                Email
                                            </label>
                                            <label className="flex items-center">
                                                <input
                                                    type="radio"
                                                    name="preferredContact"
                                                    value="phone"
                                                    checked={newLead.preferredContact === "phone"}
                                                    onChange={(e) =>
                                                        setNewLead({
                                                            ...newLead,
                                                            preferredContact: e.target.value,
                                                        })
                                                    }
                                                    className="mr-2"
                                                />
                                                Phone
                                            </label>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="flex items-center mt-6">
                                            <input
                                                type="checkbox"
                                                checked={newLead.subscribeNewsletter}
                                                onChange={(e) =>
                                                    setNewLead({
                                                        ...newLead,
                                                        subscribeNewsletter: e.target.checked,
                                                    })
                                                }
                                                className="mr-2"
                                            />
                                            Subscribe to newsletter
                                        </label>
                                    </div>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="px-6 py-4 border-t border-gray-200 flex space-x-3">
                                <button
                                    onClick={addNewLead}
                                    disabled={!newLead.fullName || !newLead.email || loading}
                                    className="flex-1 bg-[#D6312F] hover:bg-[#b72826] disabled:bg-gray-300 text-white py-3 px-6 rounded-lg font-medium transition-colors"
                                >
                                    {loading ? "Adding..." : "Add Lead"}
                                </button>
                                <button
                                    onClick={() => setShowAddModal(false)}
                                    className="px-6 py-3 border border-gray-300 rounded-lg text-gray-700 bg-white hover:bg-gray-50 font-medium transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </RoleGuard>
        </header>
    );
}
