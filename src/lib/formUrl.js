import { parseLeadSource } from "./leadSource";
import { safeHttpUrl } from "./leadView";

// The page a lead filled the form on. Newer leads have it in their own column; older ones carry it in the
// message ("Reference: http://...", "URL: ...", or the "Lead Source:" block). Returns "" when there is none,
// and only ever a plain http(s) link (the value comes from a visitor's browser).
const LABELLED = /(?:Reference|Page URL|Form URL|Source URL|URL)\s*:\s*(https?:\/\/[^\s<>"']+)/i;

export function leadFormUrl(lead) {
  if (!lead) return "";
  for (const key of ["page_url", "form_url", "url"]) {
    const link = safeHttpUrl(lead[key]);
    if (link) return link;
  }
  const message = typeof lead.message === "string" ? lead.message : "";
  const fromBlock = safeHttpUrl(parseLeadSource(message).source.page_url);
  if (fromBlock) return fromBlock;
  const m = LABELLED.exec(message);
  return m ? safeHttpUrl(m[1]) : "";
}

// A short, comparable name for a page: its path without query, hash or trailing slash.
export function formPath(url) {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "");
    return path || "/";
  } catch (e) {
    return "";
  }
}
