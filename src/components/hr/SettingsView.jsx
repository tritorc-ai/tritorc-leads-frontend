"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import hr, { errorText } from "@/lib/hrApi";
import { Badge, Card, Field, Modal, btnGhost, btnPrimary, fmtDate, inputCls } from "./ui";

const fieldErrors = (e) => e?.response?.data?.fields || {};

// ---- change your own password -------------------------------------------------------------------------------
function ChangePassword() {
  const empty = { currentPassword: "", newPassword: "", confirm: "" };
  const [f, setF] = useState(empty);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (f.newPassword !== f.confirm) { setErrors({ confirm: "The two passwords do not match." }); return; }
    setBusy(true); setErrors({});
    try {
      await hr.post("/me/password", { currentPassword: f.currentPassword, newPassword: f.newPassword });
      toast.success("Your password is changed");
      setF(empty);
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(Object.keys(fields).length ? fields : {});
      if (!Object.keys(fields).length) toast.error(errorText(err));
    } finally { setBusy(false); }
  };

  return (
    <Card title="Change your password">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Current password" error={errors.currentPassword}>
          <input type="password" className={inputCls} autoComplete="current-password" value={f.currentPassword} onChange={set("currentPassword")} required />
        </Field>
        <Field label="New password" error={errors.newPassword} hint="At least 8 characters">
          <input type="password" className={inputCls} autoComplete="new-password" value={f.newPassword} onChange={set("newPassword")} required />
        </Field>
        <Field label="Confirm new password" error={errors.confirm}>
          <input type="password" className={inputCls} autoComplete="new-password" value={f.confirm} onChange={set("confirm")} required />
        </Field>
        <div className="flex justify-end">
          <button className={btnPrimary} disabled={busy || !f.currentPassword || !f.newPassword || !f.confirm}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}Change password
          </button>
        </div>
      </form>
    </Card>
  );
}

// ---- add a colleague -----------------------------------------------------------------------------------------
function AddUser({ onClose, onAdded }) {
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErrors({});
    try {
      await hr.post("/users", f);
      toast.success(`${f.name} can now log in`);
      onAdded();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors(fields);
      if (!Object.keys(fields).length) toast.error(errorText(err));
    } finally { setBusy(false); }
  };
  return (
    <Modal title="Add an HR user" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="Full name" error={errors.name}><input className={inputCls} value={f.name} onChange={set("name")} autoComplete="off" required /></Field>
        <Field label="Work email" error={errors.email}><input type="email" className={inputCls} value={f.email} onChange={set("email")} autoComplete="off" required /></Field>
        <Field label="Temporary password" error={errors.password} hint="At least 8 characters. Tell them in person, and ask them to change it from Settings after their first login.">
          <input type="text" className={inputCls} value={f.password} onChange={set("password")} autoComplete="off" required />
        </Field>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">HR users can see every applicant, CV and offer, and can add or turn off other HR users.</p>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Add user</button>
        </div>
      </form>
    </Modal>
  );
}

// ---- reset a colleague's password -------------------------------------------------------------------------------
function ResetPassword({ user, onClose }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await hr.post(`/users/${user.id}/password`, { newPassword: pw });
      toast.success(`Password reset for ${user.name}`);
      onClose();
    } catch (err) { setError(fieldErrors(err).newPassword || errorText(err)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Reset password for ${user.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Field label="New password" error={error} hint="At least 8 characters. Tell them in person, and ask them to change it from Settings.">
          <input type="text" className={inputCls} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" required />
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={busy || pw.length < 8}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Reset password</button>
        </div>
      </form>
    </Modal>
  );
}

// ---- the team ------------------------------------------------------------------------------------------------------
function Team() {
  const [users, setUsers] = useState(null);
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const load = () => hr.get("/users").then((r) => setUsers(r.data.users)).catch((e) => toast.error(errorText(e)));
  useEffect(() => { load(); }, []);

  const toggle = async (u) => {
    if (u.active && !window.confirm(`Turn off the login for ${u.name}? They will be signed out and cannot log in until you turn it back on.`)) return;
    setBusyId(u.id);
    try {
      await hr.post(`/users/${u.id}/active`, { active: !u.active });
      toast.success(u.active ? `${u.name} can no longer log in` : `${u.name} can log in again`);
      await load();
    } catch (e) { toast.error(errorText(e)); } finally { setBusyId(null); }
  };

  return (
    <Card title="HR users" action={<button className={btnPrimary} onClick={() => setAdding(true)}>Add HR user</button>}>
      {users === null ? <p className="text-sm text-gray-500">Loading…</p> : (
        <ul className="divide-y">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{u.name} {u.you && <span className="text-xs font-normal text-gray-500">(you)</span>}</p>
                <p className="truncate text-sm text-gray-600">{u.email} · added {fmtDate(u.createdAt)}</p>
              </div>
              <Badge tone={u.active ? "green" : "gray"}>{u.active ? "Active" : "Turned off"}</Badge>
              {!u.you && (
                <div className="flex gap-2">
                  <button className={btnGhost} onClick={() => setResetting(u)}>Reset password</button>
                  <button className={btnGhost} disabled={busyId === u.id} onClick={() => toggle(u)}>{u.active ? "Turn off" : "Turn on"}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && <AddUser onClose={() => setAdding(false)} onAdded={() => { setAdding(false); load(); }} />}
      {resetting && <ResetPassword user={resetting} onClose={() => setResetting(null)} />}
    </Card>
  );
}

export default function SettingsView() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black">Settings</h1>
      <p className="text-sm text-gray-600">Your own login, and who else can use the HR area.</p>
      <div className="grid items-start gap-4 lg:grid-cols-[24rem_1fr]">
        <ChangePassword />
        <Team />
      </div>
    </div>
  );
}
