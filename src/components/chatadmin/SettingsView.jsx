"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import chatApi, { errorText } from "@/lib/chatAdminApi";
import { Badge, Card, Empty, Field, Modal, btnGhost, btnPrimary, inputCls } from "@/components/hr/ui";
import { useChatAdmin } from "./ChatAdminShell";

const DAYS = [["mon", "Monday"], ["tue", "Tuesday"], ["wed", "Wednesday"], ["thu", "Thursday"], ["fri", "Friday"], ["sat", "Saturday"], ["sun", "Sunday"]];

// ---- my password ------------------------------------------------------------------------------------------------
function Password() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    const form = e.target;
    const f = Object.fromEntries(new FormData(form));
    if (f.newPassword !== f.again) return setError("The two new passwords are not the same.");
    setBusy(true);
    setError("");
    try {
      await chatApi.post("/auth/password", { currentPassword: f.currentPassword, newPassword: f.newPassword });
      toast.success("Password changed");
      form.reset();
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <Card title="Change my password">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <Field label="Current password"><input name="currentPassword" type="password" autoComplete="current-password" required className={inputCls} /></Field>
        <Field label="New password" hint="10 to 100 characters"><input name="newPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={100} className={inputCls} /></Field>
        <Field label="New password again"><input name="again" type="password" autoComplete="new-password" required className={inputCls} /></Field>
        <div className="sm:col-span-3 flex items-center gap-3">
          <button disabled={busy} className={btnPrimary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Change password</button>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </div>
      </form>
    </Card>
  );
}

// ---- quick replies ------------------------------------------------------------------------------------------------
function QuickReplies({ supervisor }) {
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => chatApi.get("/canned").then((r) => setRows(r.data.replies)).catch((e) => toast.error(errorText(e))), []);
  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    setError("");
    try {
      if (edit.id) await chatApi.put(`/canned/${edit.id}`, f); else await chatApi.post("/canned", f);
      setEdit(null);
      load();
    } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  const remove = async (r) => {
    if (!window.confirm(`Delete the quick reply /${r.shortcut}?`)) return;
    try { await chatApi.delete(`/canned/${r.id}`); load(); } catch (e) { toast.error(errorText(e)); }
  };
  return (
    <Card title="Quick replies" action={supervisor && <button className={btnGhost} onClick={() => { setError(""); setEdit({}); }}><Plus className="h-4 w-4" />Add</button>}>
      <p className="mb-3 text-sm text-gray-600">In a chat, type <code className="rounded bg-gray-100 px-1">/shortcut</code> and send. <code className="rounded bg-gray-100 px-1">{"{name}"}</code> becomes the visitor's first name and <code className="rounded bg-gray-100 px-1">{"{agent}"}</code> yours.</p>
      {rows === null ? <div className="h-16 animate-pulse rounded-lg bg-gray-100" /> : rows.length === 0 ? <Empty>No quick replies yet.</Empty> : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0"><p><span className="font-bold">/{r.shortcut}</span> <span className="text-gray-500">{r.title}</span></p><p className="mt-0.5 whitespace-pre-wrap text-gray-700">{r.body}</p></div>
              {supervisor && <div className="flex shrink-0 gap-1"><button aria-label={`Edit ${r.shortcut}`} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" onClick={() => { setError(""); setEdit(r); }}><Pencil className="h-4 w-4" /></button><button aria-label={`Delete ${r.shortcut}`} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 hover:text-[#D6312F]" onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></button></div>}
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <Modal title={edit.id ? "Edit quick reply" : "New quick reply"} onClose={() => setEdit(null)}>
          <form onSubmit={save} className="space-y-3">
            <Field label="Shortcut" hint="Letters, numbers, - and _. Typed as /shortcut."><input name="shortcut" defaultValue={edit.shortcut || ""} required maxLength={40} className={inputCls} /></Field>
            <Field label="Title"><input name="title" defaultValue={edit.title || ""} required maxLength={120} className={inputCls} /></Field>
            <Field label="Text"><textarea name="body" defaultValue={edit.body || ""} required rows={5} maxLength={2000} className={inputCls} /></Field>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setEdit(null)}>Cancel</button><button disabled={busy} className={btnPrimary}>Save</button></div>
          </form>
        </Modal>
      )}
    </Card>
  );
}

// ---- opening hours -----------------------------------------------------------------------------------------------
function Hours({ supervisor }) {
  const [hours, setHours] = useState(undefined); // undefined while loading, null = always open
  const [busy, setBusy] = useState(false);
  useEffect(() => { chatApi.get("/hours").then((r) => setHours(r.data.hours)).catch((e) => toast.error(errorText(e))); }, []);
  if (hours === undefined) return <Card title="Opening hours"><div className="h-16 animate-pulse rounded-lg bg-gray-100" /></Card>;

  const always = hours === null;
  const setDay = (d, v) => setHours({ ...hours, days: { ...hours.days, [d]: v } });
  const save = async () => {
    setBusy(true);
    try {
      const { data } = await chatApi.put("/hours", { hours });
      setHours(data.hours);
      toast.success("Opening hours saved");
    } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Card title="Opening hours">
      <p className="mb-3 text-sm text-gray-600">Visitors are connected to a person only inside these hours and when someone is online. Otherwise they are offered a call-back request.</p>
      <label className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" disabled={!supervisor} checked={always} onChange={(e) => setHours(e.target.checked ? null : { tz: "Asia/Dubai", days: { mon: ["09:00", "18:00"], tue: ["09:00", "18:00"], wed: ["09:00", "18:00"], thu: ["09:00", "18:00"], fri: ["09:00", "18:00"] } })} />
        Always open (whenever an agent is online)
      </label>
      {!always && (
        <div className="space-y-2">
          <Field label="Time zone" hint="A name like Asia/Dubai or Asia/Kolkata"><input disabled={!supervisor} value={hours.tz} onChange={(e) => setHours({ ...hours, tz: e.target.value })} className={`${inputCls} max-w-xs`} /></Field>
          {DAYS.map(([key, label]) => {
            const span = hours.days[key];
            return (
              <div key={key} className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex w-36 items-center gap-2 font-semibold"><input type="checkbox" disabled={!supervisor} checked={!!span} onChange={(e) => setDay(key, e.target.checked ? ["09:00", "18:00"] : null)} />{label}</label>
                {span ? <><input type="time" aria-label={`${label} opens`} disabled={!supervisor} value={span[0]} onChange={(e) => setDay(key, [e.target.value, span[1]])} className="rounded-lg border px-2 py-1" />to<input type="time" aria-label={`${label} closes`} disabled={!supervisor} value={span[1]} onChange={(e) => setDay(key, [span[0], e.target.value])} className="rounded-lg border px-2 py-1" /></> : <span className="text-gray-400">Closed</span>}
              </div>
            );
          })}
        </div>
      )}
      {supervisor && <button className={`${btnPrimary} mt-4`} disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save hours</button>}
    </Card>
  );
}

// ---- the team (supervisors) ------------------------------------------------------------------------------------------
function Team({ me }) {
  const [rows, setRows] = useState(null);
  const [modal, setModal] = useState(null); // { mode: 'add' } | { mode: 'password', agent }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => chatApi.get("/agents").then((r) => setRows(r.data.agents)).catch((e) => toast.error(errorText(e))), []);
  useEffect(() => { load(); }, [load]);

  const patch = async (a, body, ok) => {
    try { await chatApi.patch(`/agents/${a.id}`, body); if (ok) toast.success(ok); load(); } catch (e) { toast.error(errorText(e)); load(); }
  };
  const add = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    setErrors({});
    try { await chatApi.post("/agents", f); toast.success("Login created"); setModal(null); load(); }
    catch (err) { setErrors(err.response?.data?.fields || { form: errorText(err) }); } finally { setBusy(false); }
  };
  const reset = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    setBusy(true);
    setErrors({});
    try { await chatApi.patch(`/agents/${modal.agent.id}`, { newPassword: f.newPassword }); toast.success("Password reset"); setModal(null); }
    catch (err) { setErrors({ form: errorText(err) }); } finally { setBusy(false); }
  };
  return (
    <Card title="Team" action={<button className={btnGhost} onClick={() => { setErrors({}); setModal({ mode: "add" }); }}><Plus className="h-4 w-4" />Add agent</button>}>
      {rows === null ? <div className="h-16 animate-pulse rounded-lg bg-gray-100" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-xs uppercase tracking-wide text-gray-500"><th className="py-2 pr-3">Name</th><th className="pr-3">Role</th><th className="pr-3">Team</th><th className="pr-3">Chats at once</th><th className="pr-3">Status</th><th /></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-b last:border-0">
                  <td className="py-2 pr-3"><p className="font-semibold">{a.name}</p><p className="text-xs text-gray-500">{a.email}</p></td>
                  <td className="pr-3"><select aria-label={`Role of ${a.name}`} disabled={a.id === me.id} value={a.role} onChange={(e) => patch(a, { role: e.target.value }, "Role changed")} className="rounded-lg border bg-white px-2 py-1"><option value="agent">Agent</option><option value="supervisor">Supervisor</option></select></td>
                  <td className="pr-3">{a.team}</td>
                  <td className="pr-3"><input aria-label={`Chats at once for ${a.name}`} type="number" min={1} max={20} defaultValue={a.maxChats} onBlur={(e) => Number(e.target.value) !== Number(a.maxChats) && patch(a, { maxChats: Number(e.target.value) }, "Saved")} className="w-16 rounded-lg border px-2 py-1" /></td>
                  <td className="pr-3">{a.active ? <Badge tone={a.presence === "online" ? "green" : a.presence === "away" ? "amber" : "gray"}>{a.presence}</Badge> : <Badge tone="red">Turned off</Badge>}</td>
                  <td className="space-x-1 text-right whitespace-nowrap">
                    {a.id !== me.id && <button className={btnGhost} onClick={() => patch(a, { active: !a.active }, a.active ? "Login turned off" : "Login turned on")}>{a.active ? "Turn off" : "Turn on"}</button>}
                    {a.id !== me.id && <button className={btnGhost} onClick={() => { setErrors({}); setModal({ mode: "password", agent: a }); }}>Reset password</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {modal?.mode === "add" && (
        <Modal title="Add an agent" onClose={() => setModal(null)}>
          <form onSubmit={add} className="space-y-3">
            <Field label="Name" error={errors.name}><input name="name" required className={inputCls} /></Field>
            <Field label="Email" error={errors.email}><input name="email" type="email" required autoComplete="off" className={inputCls} /></Field>
            <Field label="Password" error={errors.password} hint="10 to 100 characters. Share it with them privately."><input name="password" type="password" required minLength={10} maxLength={100} autoComplete="new-password" className={inputCls} /></Field>
            <Field label="Role" error={errors.role}><select name="role" defaultValue="agent" className={inputCls}><option value="agent">Agent</option><option value="supervisor">Supervisor</option></select></Field>
            {errors.form && <p role="alert" className="text-sm text-red-600">{errors.form}</p>}
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setModal(null)}>Cancel</button><button disabled={busy} className={btnPrimary}>Create login</button></div>
          </form>
        </Modal>
      )}
      {modal?.mode === "password" && (
        <Modal title={`Reset password for ${modal.agent.name}`} onClose={() => setModal(null)}>
          <form onSubmit={reset} className="space-y-3">
            <Field label="New password" hint="10 to 100 characters"><input name="newPassword" type="password" required minLength={10} maxLength={100} autoComplete="new-password" className={inputCls} /></Field>
            {errors.form && <p role="alert" className="text-sm text-red-600">{errors.form}</p>}
            <div className="flex justify-end gap-2"><button type="button" className={btnGhost} onClick={() => setModal(null)}>Cancel</button><button disabled={busy} className={btnPrimary}>Reset password</button></div>
          </form>
        </Modal>
      )}
    </Card>
  );
}

export default function SettingsView() {
  const { agent } = useChatAdmin();
  const supervisor = agent?.role === "supervisor";
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <h1 className="text-2xl font-black">Settings</h1>
      <Password />
      <QuickReplies supervisor={supervisor} />
      <Hours supervisor={supervisor} />
      {supervisor ? <Team me={agent} /> : <p className="text-sm text-gray-500">Only a supervisor can manage the team.</p>}
    </div>
  );
}
