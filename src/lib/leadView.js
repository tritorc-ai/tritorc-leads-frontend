import { parseLeadSource, splitLocation, campaignFromUrl } from "./leadSource";
import { splitVisitor } from "./visitorBlock";
import { findCountryByPhone } from "./countryDial";

// Everything the dashboard shows about a lead, whether it was saved before or after the
// newer columns existed (older leads carry the source in the message and the country in the phone).
// What the Leads table shows in its Location column: the place when the visitor shared their location,
// otherwise why there is none. kind: "exact" | "declined" | "unavailable" | "none".
function locationSummary(location) {
  if (!location) return { kind: "none", text: "" };
  if (location.latitude === undefined) {
    return location.status === "denied" ? { kind: "declined", text: "Declined" } : { kind: "unavailable", text: "Not available" };
  }
  const place = [location.city, location.region].filter(Boolean).join(", ");
  return { kind: "exact", text: place || `${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}` };
}

// Page URLs come from visitors' browsers, so only plain web links may become clickable (blocks javascript: URLs).
export function safeHttpUrl(value) {
  try {
    const u = new URL(String(value || ""));
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
  } catch (e) {
    return "";
  }
}

export function leadView(lead) {
  const withoutLocation = splitLocation(lead.message);
  const location = withoutLocation.location;
  const withoutVisitor = splitVisitor(withoutLocation.message);
  const visitor = withoutVisitor.visitor;
  const parsed = parseLeadSource(withoutVisitor.message);
  const pageUrl = lead.page_url || parsed.source.page_url || "";
  const fromPhone = findCountryByPhone(lead.phone);
  const countryCode = lead.country_code || (fromPhone && fromPhone.dial) || "";
  const phone = String(lead.phone || "");
  const digits = phone.replace(/\D/g, "");
  const countryName = lead.country_name || (fromPhone && fromPhone.name) || "";

  // The country is the visitor's location country when they allowed location, else the phone's.
  const countrySource = !countryName ? "" : location && location.country && location.country === countryName ? "location" : "phone";
  const phoneCountry = fromPhone ? fromPhone.name : "";

  // How long the visitor took between arriving and sending the form.
  const secondsToSubmit =
    visitor && visitor.firstSeen && lead.created_at
      ? Math.max(0, Math.round((new Date(lead.created_at) - new Date(visitor.firstSeen)) / 1000))
      : null;

  return {
    message: parsed.message,
    location,
    visitor,
    secondsToSubmit,
    locationSummary: locationSummary(location),
    place: location ? [location.city, location.region, location.country].filter(Boolean).join(", ") : "",
    pageName: lead.page_name || parsed.source.page_name || "",
    pageUrl,
    pageLink: safeHttpUrl(pageUrl),
    referrer: lead.referrer || parsed.source.referrer || "",
    campaignId: lead.campaign_id || campaignFromUrl(pageUrl),
    countryCode,
    countryName,
    countrySource, // "location" | "phone" | ""
    // Shown only when the phone's country differs from the country the lead is filed under.
    phoneCountry: phoneCountry && phoneCountry !== countryName ? phoneCountry : "",
    phoneLocal: countryCode && phone.startsWith(countryCode) ? phone.slice(countryCode.length).trim() : phone,
    whatsappUrl: digits ? `https://wa.me/${digits}` : "",
    replies: lead.replies || [],
  };
}
