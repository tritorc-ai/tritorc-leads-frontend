"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, CheckCheck, ExternalLink, Inbox, MapPin } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ago, fmtSeconds, fullDate } from "@/lib/adminDates";
import { leadView } from "@/lib/leadView";
import StatusBadge from "./StatusBadge";

function SortHead({ label, column, sort, order, onSort, className }) {
  const active = sort === column;
  const Icon = !active ? ArrowUpDown : order === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"}>
      <button onClick={() => onSort(column)} className="inline-flex items-center gap-1 font-semibold hover:text-[#D6312F]">
        {label}
        <Icon className={`h-3.5 w-3.5 ${active ? "text-[#D6312F]" : "text-gray-400"}`} />
      </button>
    </TableHead>
  );
}

// The place a lead was when they sent the enquiry. A pin means they shared their exact location.
function LocationCell({ summary }) {
  if (summary.kind === "exact") {
    return (
      <p className="flex max-w-[12rem] items-start gap-1" title={summary.text}>
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D6312F]" aria-label="Exact location shared" />
        <span className="truncate">{summary.text}</span>
      </p>
    );
  }
  if (summary.kind === "none") return <span className="text-gray-400">—</span>;
  return <span className="text-xs text-gray-400">{summary.text}</span>;
}

function Empty() {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center text-gray-500">
      <Inbox className="h-10 w-10 text-gray-300" />
      <p className="font-semibold text-gray-700">No leads match these filters</p>
      <p className="text-sm">Try clearing a filter or widening the date range.</p>
    </div>
  );
}

export default function LeadsTable({ leads, loading, sort, order, onSort, onOpen, selectedId }) {
  const showSkeleton = loading && leads.length === 0;

  if (!showSkeleton && leads.length === 0) {
    return (
      <div className="rounded-xl border bg-white">
        <Empty />
      </div>
    );
  }

  return (
    <div className={`transition-opacity ${loading && !showSkeleton ? "opacity-60" : ""}`}>
      {/* Desktop and tablet: table */}
      <div className="hidden overflow-hidden rounded-xl border bg-white md:block">
        <Table>
          <TableHeader className="bg-gray-50">
            <TableRow>
              <SortHead label="Lead" column="name" sort={sort} order={order} onSort={onSort} />
              <TableHead>Contact</TableHead>
              <SortHead label="Country" column="country_name" sort={sort} order={order} onSort={onSort} />
              <TableHead>Location</TableHead>
              <SortHead label="Campaign / page" column="campaign_id" sort={sort} order={order} onSort={onSort} />
              <TableHead className="hidden xl:table-cell">Message</TableHead>
              <TableHead className="hidden xl:table-cell">Visitor</TableHead>
              <SortHead label="Status" column="status" sort={sort} order={order} onSort={onSort} />
              <TableHead>Replies</TableHead>
              <SortHead label="Received" column="created_at" sort={sort} order={order} onSort={onSort} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {showSkeleton
              ? Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    {Array.from({ length: 10 }).map((__, j) => (
                      <TableCell key={j} className={j === 5 || j === 6 ? "hidden xl:table-cell" : undefined}>
                        <Skeleton className="h-4 w-full" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              : leads.map((lead) => {
                  const v = leadView(lead);
                  return (
                    <TableRow
                      key={lead.id}
                      tabIndex={0}
                      onClick={() => onOpen(lead)}
                      onKeyDown={(e) => e.key === "Enter" && onOpen(lead)}
                      className={`cursor-pointer hover:bg-red-50/40 ${selectedId === lead.id ? "bg-red-50/60" : ""}`}
                    >
                      <TableCell>
                        <p className="font-semibold">{lead.name}</p>
                        <p className="text-xs text-gray-500">{lead.company || "—"}</p>
                        <p className="font-mono text-[11px] text-gray-400">#{lead.id}</p>
                      </TableCell>
                      <TableCell>
                        <p className="max-w-[14rem] truncate">{lead.email}</p>
                        <p className="text-xs text-gray-500">{lead.phone || "—"}</p>
                      </TableCell>
                      <TableCell>
                        {v.countryName ? (
                          <>
                            <p>{v.countryName}</p>
                            {v.countrySource && (
                              <p className="text-[11px] text-gray-400">{v.countrySource === "location" ? "from location" : "from phone"}</p>
                            )}
                          </>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <LocationCell summary={v.locationSummary} />
                      </TableCell>
                      <TableCell>
                        <p className="font-mono text-xs">{v.campaignId || "—"}</p>
                        {v.pageLink ? (
                          <a
                            href={v.pageLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex max-w-[14rem] items-center gap-1 text-xs text-[#D6312F] hover:underline"
                            title={`Open the form page: ${v.pageUrl}`}
                          >
                            <span className="truncate">{v.pageName || v.pageUrl}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="max-w-[14rem] truncate text-xs text-gray-500" title={v.pageName}>
                            {v.pageName || "—"}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="hidden xl:table-cell">
                        <p className="line-clamp-2 max-w-[16rem] text-xs text-gray-600" title={v.message}>
                          {v.message || <span className="text-gray-400">—</span>}
                        </p>
                      </TableCell>
                      <TableCell className="hidden xl:table-cell">
                        {v.visitor ? (
                          <>
                            <p className="text-xs capitalize">{v.visitor.device || "—"}</p>
                            <p className="text-[11px] text-gray-400">
                              {[v.visitor.pages ? `${v.visitor.pages} page${Number(v.visitor.pages) === 1 ? "" : "s"}` : "", v.secondsToSubmit !== null ? fmtSeconds(v.secondsToSubmit) : ""]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </p>
                          </>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={lead.status} />
                      </TableCell>
                      <TableCell>
                        {v.replies.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700" title={v.replies.map((r) => r.template).join(", ")}>
                            <CheckCheck className="h-4 w-4" /> {v.replies.length}
                          </span>
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-gray-600" title={fullDate(lead.created_at)}>
                        {ago(lead.created_at)}
                      </TableCell>
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      </div>

      {/* Phones: cards */}
      <div className="space-y-3 md:hidden">
        {showSkeleton
          ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 w-full rounded-xl" />)
          : leads.map((lead) => {
              const v = leadView(lead);
              return (
                <button
                  key={lead.id}
                  onClick={() => onOpen(lead)}
                  className="block w-full rounded-xl border bg-white p-4 text-left shadow-sm active:bg-gray-50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{lead.name}</p>
                      <p className="truncate text-xs text-gray-500">{lead.company || lead.email}</p>
                    </div>
                    <StatusBadge status={lead.status} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                    <span className="flex min-w-0 items-center gap-1">
                      {v.locationSummary.kind === "exact" && <MapPin className="h-3.5 w-3.5 shrink-0 text-[#D6312F]" aria-label="Exact location shared" />}
                      <span className="truncate">
                        {v.locationSummary.kind === "exact" && v.locationSummary.text
                          ? `${v.locationSummary.text}, ${v.countryName || "Unknown country"}`
                          : v.countryName || "Unknown country"}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {v.replies.length > 0 && <CheckCheck className="h-4 w-4 text-green-700" />}
                      {ago(lead.created_at)}
                    </span>
                  </div>
                </button>
              );
            })}
      </div>
    </div>
  );
}
