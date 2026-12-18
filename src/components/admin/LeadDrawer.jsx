"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Copy, ExternalLink, Loader2, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { previewTemplate, sendPPCReply } from "@/lib/api";
import { ago, fmtSeconds, fullDate } from "@/lib/adminDates";
import { leadView } from "@/lib/leadView";
import MailPreview from "./MailPreview";
import StatusBadge from "./StatusBadge";
import TranslateBox from "./TranslateBox";
import { STATUSES } from "./status";
import { REPLY_BUTTONS, replyLabel } from "./replyButtons";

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

export default function LeadDrawer({ lead, canEdit, onClose, onStatusChange, onReplied }) {
  const [sending, setSending] = useState(null);
  const [confirm, setConfirm] = useState(null); // { btn, previous }
  const [mail, setMail] = useState({ preview: null, loading: false, error: "" }); // the mail about to be sent, for the confirm dialog
  const open = !!lead;
  const v = lead ? leadView(lead) : null;

  const send = async (btn, force) => {
    setSending(btn.template);
    try {
      const res = await sendPPCReply(lead.id, btn.template, force);
      onReplied(lead.id, btn.template, res.status);
      toast.success(`Sent to ${res.to || lead.email}`);
    } catch (err) {
      const code = err?.response?.status;
      if (code === 401 || code === 469) return; // session ended: the login screen takes over
      toast.error(err?.response?.data?.error || "Could not send the email. Please try again.");
    } finally {
      setSending(null);
    }
  };

  // Show the actual mail (with this lead's details, and any wording saved in Settings) before it is sent.
  const confirmTemplate = confirm && confirm.btn.template;
  const confirmLeadId = lead && lead.id;
  useEffect(() => {
    if (!confirmTemplate || !confirmLeadId) return undefined;
    const controller = new AbortController();
    setMail({ preview: null, loading: true, error: "" });
    previewTemplate(confirmTemplate, { leadId: confirmLeadId }, { signal: controller.signal })
      .then((preview) => setMail({ preview, loading: false, error: "" }))
      .catch((err) => {
        if (controller.signal.aborted || err?.code === "ERR_CANCELED") return;
        setMail({ preview: null, loading: false, error: err?.response?.data?.error || "Could not load the preview." });
      });
    return () => controller.abort();
  }, [confirmTemplate, confirmLeadId]);

  const askToSend = (btn) => {
    const previous = v.replies.filter((r) => r.template === btn.template).pop();
    setConfirm({ btn, previous });
  };

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full overflow-y-auto bg-white text-gray-900 sm:max-w-xl">
          {lead && (
            <>
              <SheetHeader className="pr-6 text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="text-xl font-black">{lead.name}</SheetTitle>
                  <StatusBadge status={lead.status} />
                </div>
                <SheetDescription title={fullDate(lead.created_at)}>
                  Received {ago(lead.created_at)} · {fullDate(lead.created_at)}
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
                      {lead.phone && (
                        <span>
                          {v.countryCode && <span className="mr-1 rounded bg-white px-1.5 py-0.5 text-xs font-bold text-gray-600 border">{v.countryCode}</span>}
                          {v.phoneLocal}
                        </span>
                      )}
                    </Field>
                    {lead.phone && (
                      <div className="flex shrink-0 items-center">
                        <CopyButton text={lead.phone} label="phone" />
                        <a href={`tel:${lead.phone.replace(/\s/g, "")}`} aria-label="Call" title="Call" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                          <Phone className="h-4 w-4" />
                        </a>
                        {v.whatsappUrl && (
                          <a href={v.whatsappUrl} target="_blank" rel="noopener noreferrer" aria-label="Open WhatsApp" title="Open WhatsApp" className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-green-600">
                            <MessageCircle className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Company">{lead.company}</Field>
                    <Field label="Country">
                      {v.countryName && (
                        <span>
                          {v.countryName}
                          <span className="ml-1 text-xs font-normal text-gray-400">
                            {v.countrySource === "location" ? "(from location)" : "(from phone number)"}
                          </span>
                        </span>
                      )}
                    </Field>
                  </div>
                </section>

                {/* Message */}
                <section>
                  <p className="mb-1 text-xs font-bold uppercase text-gray-500">Message</p>
                  <div className="whitespace-pre-wrap break-words rounded-lg border bg-white p-4 text-sm text-gray-700">
                    {v.message || <span className="text-gray-400">No message</span>}
                  </div>
                  {canEdit && <TranslateBox key={lead.id} leadId={lead.id} hasMessage={!!v.message} />}
                </section>

                {/* Source */}
                <section className="grid grid-cols-2 gap-3">
                  <Field label="Campaign ID">{v.campaignId && <span className="font-mono">{v.campaignId}</span>}</Field>
                  <Field label="Page">{v.pageName}</Field>
                  {v.pageUrl && (
                    <div className="col-span-2">
                      <p className="text-xs font-bold uppercase text-gray-500">Form page</p>
                      {v.pageLink ? (
                        <a
                          href={v.pageLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 flex items-start gap-2 break-all rounded border bg-gray-50 p-2 text-xs text-[#D6312F] hover:bg-red-50 hover:underline"
                        >
                          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{v.pageUrl}</span>
                        </a>
                      ) : (
                        <p className="mt-0.5 break-all rounded border bg-gray-50 p-2 text-xs text-gray-600">{v.pageUrl}</p>
                      )}
                    </div>
                  )}
                  {v.referrer && <Field label="Referrer" className="col-span-2">{v.referrer}</Field>}
                </section>

                {v.location && (
                  <section>
                    <p className="text-xs font-bold uppercase text-gray-500">Location</p>
                    {v.location.latitude !== undefined ? (
                      <>
                        {v.place && <p className="mt-0.5 text-base font-semibold">{v.place}</p>}
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-medium">
                          <MapPin className="h-4 w-4 text-gray-400" />
                          {v.location.latitude.toFixed(4)}, {v.location.longitude.toFixed(4)}
                          {v.location.accuracy !== undefined && <span className="font-normal text-gray-500">(±{v.location.accuracy} m)</span>}
                          <a
                            href={`https://www.google.com/maps?q=${v.location.latitude},${v.location.longitude}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                          >
                            Open in Google Maps <ExternalLink className="h-3 w-3" />
                          </a>
                        </p>
                        {!v.place && <p className="mt-1 text-xs text-gray-400">Place name not available; the country comes from the phone number.</p>}
                      </>
                    ) : (
                      <p className="mt-0.5 text-sm text-gray-500">
                        {v.location.status === "denied"
                          ? "The visitor chose not to share their location. The country comes from their phone number."
                          : "Location could not be detected. The country comes from their phone number."}
                      </p>
                    )}
                    {v.phoneCountry && <p className="mt-1 text-xs text-gray-500">Their phone number is from {v.phoneCountry}.</p>}
                  </section>
                )}

                {v.visitor && (
                  <section>
                    <p className="text-xs font-bold uppercase text-gray-500">Visitor</p>
                    <div className="mt-1 grid grid-cols-2 gap-3">
                      <Field label="Device">{v.visitor.device && <span className="capitalize">{v.visitor.device}</span>}</Field>
                      <Field label="Browser language">{v.visitor.language}</Field>
                      <Field label="Time zone">{v.visitor.timeZone}</Field>
                      <Field label="Pages viewed">{v.visitor.pages ? String(v.visitor.pages) : ""}</Field>
                      <Field label="First arrived">{v.visitor.firstSeen ? fullDate(v.visitor.firstSeen) : ""}</Field>
                      <Field label="Time to send the form">{v.secondsToSubmit !== null ? fmtSeconds(v.secondsToSubmit) : ""}</Field>
                    </div>
                  </section>
                )}

                {/* Lead record */}
                <section>
                  <p className="text-xs font-bold uppercase text-gray-500">Lead record</p>
                  <div className="mt-1 grid grid-cols-2 gap-3">
                    <Field label="Lead ID">
                      <span className="font-mono">#{lead.id}</span>
                    </Field>
                    <Field label="Last updated">{lead.updated_at ? fullDate(lead.updated_at) : ""}</Field>
                    <Field label="First reply">{lead.first_contacted_at ? fullDate(lead.first_contacted_at) : ""}</Field>
                    <Field label="Time to first reply">
                      {lead.first_contacted_at && lead.created_at
                        ? fmtSeconds(Math.max(0, Math.round((new Date(lead.first_contacted_at) - new Date(lead.created_at)) / 1000)))
                        : ""}
                    </Field>
                    <Field label="Network country">{lead.ip_country_code}</Field>
                    <Field label="Google Ads click">
                      {(lead.gclid || lead.gbraid) && (
                        <span className="break-all font-mono text-xs" title={lead.gclid || lead.gbraid}>
                          {String(lead.gclid || lead.gbraid).slice(0, 24)}
                          {String(lead.gclid || lead.gbraid).length > 24 ? "…" : ""}
                        </span>
                      )}
                    </Field>
                  </div>
                </section>

                {/* Status */}
                <section className="border-t pt-4">
                  <label className="text-xs font-bold uppercase text-gray-500" htmlFor="lead-status">
                    Status
                  </label>
                  <div className="mt-1">
                    <select
                      id="lead-status"
                      value={String(lead.status).toLowerCase()}
                      disabled={!canEdit}
                      onChange={(e) => onStatusChange(lead.id, e.target.value)}
                      className="h-9 rounded-lg border bg-white px-3 text-sm font-semibold disabled:opacity-60"
                    >
                      {STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    {!canEdit && <span className="ml-2 text-xs text-gray-500">Your role can view but not change leads.</span>}
                  </div>
                </section>

                {/* Replies */}
                {canEdit && (
                  <section className="border-t pt-4">
                    <p className="mb-2 text-xs font-bold uppercase text-gray-500">Reply (sent from response@tritorc.com)</p>
                    <div className="flex flex-wrap gap-2">
                      {REPLY_BUTTONS.map((btn) => {
                        const done = v.replies.some((r) => r.template === btn.template);
                        return (
                          <button
                            key={btn.template}
                            type="button"
                            disabled={sending !== null}
                            onClick={() => askToSend(btn)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50 ${
                              done ? "border-green-300 bg-green-50 text-green-700" : "bg-white text-gray-800 hover:bg-gray-50"
                            }`}
                          >
                            {sending === btn.template ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : done ? <Check className="h-3.5 w-3.5" /> : null}
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                    {v.replies.length > 0 && (
                      <ul className="mt-3 space-y-1 text-xs text-gray-500">
                        {v.replies.map((r, i) => (
                          <li key={i}>
                            ✓ {replyLabel(r.template)} · {ago(r.sent_at)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto bg-white text-gray-900">
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm && confirm.previous ? "Send this reply again?" : "Send this reply?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm && confirm.previous
                ? `"${confirm.btn.label}" was already sent to ${lead && lead.email} ${ago(confirm.previous.sent_at)}. Send it again?`
                : confirm && `Send ${confirm.btn.what} to ${lead && lead.email}? It goes out from response@tritorc.com right away.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <MailPreview preview={mail.preview} loading={mail.loading} error={mail.error} height={240} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-[#D6312F] hover:bg-[#b72826]" onClick={() => confirm && send(confirm.btn, !!confirm.previous)}>
              Send
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
