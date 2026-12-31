"use client";

import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { format } from "date-fns";
import { Check, Copy, Download, ExternalLink, FileText, Mail, MessageCircle, Phone } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import StatusBadge from "@/components/admin/StatusBadge";
import api from "@/lib/axios";
import { ago, fullDate } from "@/lib/adminDates";
import { findCountryByPhone } from "@/lib/countryDial";
import { leadFormUrl } from "@/lib/formUrl";
import LeadReplyPanel from "./LeadReplyPanel";

const STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "qualified", label: "Qualified" },
  { value: "hot", label: "Hot" },
];

const TITLES = { contact: "Contact lead", product: "Product lead", distribution: "Distribution lead" };

const safe = (fn, fallback = "") => {
  try {
    return fn();
  } catch (e) {
    return fallback;
  }
};
const day = (value) => (value ? safe(() => format(new Date(value), "d MMM yyyy")) : "");
const words = (value) => (value ? String(value).replace(/[_-]+/g, " ") : "");
const size = (bytes) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

function Field({ label, children, className = "" }) {
  return (
    <div className={className}>
      <p className="text-xs font-bold uppercase text-gray-500">{label}</p>
      <div className="mt-0.5 break-words text-sm font-medium">{children || <span className="text-gray-400">—</span>}</div>
    </div>
  );
}

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch (e) {
          toast.error("Could not copy");
        }
      }}
      className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
    >
      {done ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

// Files the visitor attached to a product enquiry. They need the login header, so each one is fetched and then
// handed to the browser as a download. Uses the same client, and so the same login, as the leads tables.
function Attachments({ leadId }) {
  const [files, setFiles] = useState([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    api
      .get(`/lead/${leadId}/attachments`)
      .then((res) => live && setFiles(res.data.items || []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [leadId]);

  const download = async (file) => {
    try {
      const res = await api.get(`/lead/${leadId}/attachments/${file.id}`, { responseType: "blob", timeout: 60000 });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.file_name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      toast.error("Could not download the file.");
    }
  };

  if (!failed && !files.length) return null;

  return (
    <section>
      <p className="mb-1 text-xs font-bold uppercase text-gray-500">Attachments</p>
      {failed ? (
        <p role="alert" className="text-sm text-red-700">Could not load the attached files.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {files.map((f) => (
            <li key={f.id} className="!m-0 !pl-0">
              <button
                type="button"
                onClick={() => download(f)}
                title={`Download ${f.file_name}`}
                className="flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm hover:border-[#D6312F]"
              >
                <Download className="h-4 w-4 shrink-0 text-gray-500" />
                <span className="mr-auto truncate">{f.file_name}</span>
                <span className="shrink-0 text-xs text-gray-500">{size(f.size_bytes)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// A contact / product / distribution lead opened in the same side panel the /admin PPC leads use: contact card,
// message, the lead's own details, status, and the email replies. canEdit follows the role; viewers can only read.
export default function LegacyLeadDrawer({ kind, lead, role, onClose, onStatusChange }) {
  const canEdit = ["superadmin", "admin", "editor"].includes(role);
  const open = !!lead;
  const country = lead ? findCountryByPhone(lead.phone) : null;
  const phone = lead ? String(lead.phone || "") : "";
  const digits = phone.replace(/\D/g, "");
  const phoneLocal = country && phone.startsWith(country.dial) ? phone.slice(country.dial.length).trim() : phone;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto bg-white text-gray-900 sm:max-w-xl">
        {lead && (
          <>
            <SheetHeader className="pr-6 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <SheetTitle className="text-xl font-black">{lead.full_name}</SheetTitle>
                <StatusBadge status={lead.status} />
              </div>
              <SheetDescription title={safe(() => fullDate(lead.created_at))}>
                {TITLES[kind]} · Received {safe(() => ago(lead.created_at))} · {safe(() => fullDate(lead.created_at))}
              </SheetDescription>
            </SheetHeader>

            <div className="mt-6 space-y-5">
              {/* Contact */}
              <section className="space-y-3 rounded-xl border bg-gray-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Field label="Email" className="min-w-0">
                    <a className="break-all text-blue-600 hover:underline" href={`mailto:${lead.email}`}>
                      {lead.email}
                    </a>
                  </Field>
                  <div className="flex shrink-0 items-center">
                    <CopyButton text={lead.email} label="email" />
                    <a href={`mailto:${lead.email}`} aria-label="Write an email" title="Write an email" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                      <Mail className="h-4 w-4" />
                    </a>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <Field label="Phone">
                    {phone && (
                      <span>
                        {country && <span className="mr-1 rounded border bg-white px-1.5 py-0.5 text-xs font-bold text-gray-600">{country.dial}</span>}
                        {phoneLocal}
                      </span>
                    )}
                  </Field>
                  {phone && (
                    <div className="flex shrink-0 items-center">
                      <CopyButton text={phone} label="phone" />
                      <a href={`tel:${phone.replace(/\s/g, "")}`} aria-label="Call" title="Call" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                        <Phone className="h-4 w-4" />
                      </a>
                      {digits && (
                        <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" aria-label="Open WhatsApp" title="Open WhatsApp" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-green-600">
                          <MessageCircle className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Company">{lead.company}</Field>
                  <Field label="Country">
                    {country && (
                      <span>
                        {country.name}
                        <span className="ml-1 text-xs font-normal text-gray-400">(from phone number)</span>
                      </span>
                    )}
                  </Field>
                </div>
              </section>

              {/* Message */}
              <section>
                {lead.subject && (
                  <div className="mb-3">
                    <p className="text-xs font-bold uppercase text-gray-500">Subject</p>
                    <p className="mt-0.5 text-sm font-semibold">{lead.subject}</p>
                  </div>
                )}
                <p className="mb-1 text-xs font-bold uppercase text-gray-500">Message</p>
                <div className="whitespace-pre-wrap break-words rounded-lg border bg-white p-4 text-sm text-gray-700">
                  {lead.message || <span className="text-gray-400">No message</span>}
                </div>
              </section>

              {/* Product leads only: contact lead ids belong to a different table. */}
              {kind === "product" && <Attachments key={lead.id} leadId={lead.id} />}

              {/* This lead's own details */}
              <section className="grid grid-cols-2 gap-3">
                {lead.product_name && <Field label="Product">{lead.product_name}</Field>}
                {lead.region_of_interest && <Field label="Region of interest">{lead.region_of_interest}</Field>}
                {lead.location && lead.location !== "Not Specified" && <Field label="Location">{lead.location}</Field>}
                {lead.project_status && (
                  <Field label="Project status">
                    <span className="capitalize">{words(lead.project_status)}</span>
                  </Field>
                )}
                {lead.quotation_deadline && <Field label="Quotation deadline">{day(lead.quotation_deadline)}</Field>}
                {lead.preferred_contact_method && (
                  <Field label="Prefers">
                    <span className="capitalize">{lead.preferred_contact_method}</span>
                  </Field>
                )}
                {lead.subscribe_newsletter !== undefined && lead.subscribe_newsletter !== null && (
                  <Field label="Newsletter">{lead.subscribe_newsletter ? "Subscribed" : "Not subscribed"}</Field>
                )}
                {lead.pdfFile && (
                  <Field label="Attachment" className="col-span-2">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-4 w-4 text-gray-500" /> {lead.pdfFile}
                    </span>
                  </Field>
                )}
                <Field label="Lead ID">
                  <span className="font-mono">#{lead.id}</span>
                </Field>
                <Field label="Last updated">{lead.updated_at ? safe(() => fullDate(lead.updated_at)) : ""}</Field>
                {leadFormUrl(lead) && (
                  <Field label="Form page">
                    <a
                      href={leadFormUrl(lead)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1 break-all text-[#D6312F] hover:underline"
                      title="Open the page this form was filled on"
                    >
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{leadFormUrl(lead)}</span>
                    </a>
                  </Field>
                )}
              </section>

              {/* Status */}
              <section className="border-t pt-4">
                <label className="text-xs font-bold uppercase text-gray-500" htmlFor="legacy-lead-status">
                  Status
                </label>
                <div className="mt-1">
                  <select
                    id="legacy-lead-status"
                    value={String(lead.status).toLowerCase()}
                    disabled={!canEdit}
                    onChange={(e) => onStatusChange(lead.id, e.target.value)}
                    className="h-9 rounded-lg border bg-white px-3 text-sm font-semibold disabled:opacity-60"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                  {!canEdit && <span className="ml-2 text-xs text-gray-500">Your role can view but not change leads.</span>}
                </div>
              </section>

              {/* Replies (editors and above) */}
              <LeadReplyPanel kind={kind} lead={lead} role={role} onStatusChange={(status) => onStatusChange(lead.id, status, { fromReply: true })} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
