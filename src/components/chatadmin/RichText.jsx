"use client";

// Draws what the assistant wrote the way the visitor saw it: paragraphs, "## " headings, "- " and "1." lists, **bold** and
// [text](link). Nothing is inserted as HTML. A link is kept only when it points at the Tritorc website (a path, or a
// tritorc.com address) and opens it in a new tab.
import { Fragment } from "react";

const SITE = (process.env.NEXT_PUBLIC_WEBSITE_URL || "https://www.tritorc.com").replace(/\/$/, "");

export function siteHref(url) {
  if (typeof url !== "string") return null;
  if (url.startsWith("/") && !url.startsWith("//")) return `${SITE}${url}`;
  try {
    const u = new URL(url);
    if (u.protocol === "https:" && /^(www\.)?tritorc\.com$/i.test(u.hostname)) return u.href;
  } catch { /* not a URL */ }
  return null;
}

const INLINE = /(\[[^\]]{1,200}\]\([^)\s]{1,500}\)|\*\*[^*]{1,200}\*\*)/g;

function inline(line, key) {
  return line.split(INLINE).filter(Boolean).map((part, i) => {
    const k = `${key}-${i}`;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const href = siteHref(link[2]);
      return href ? <a key={k} href={href} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">{link[1]}</a> : <Fragment key={k}>{link[1]}</Fragment>;
    }
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    return bold ? <strong key={k}>{bold[1]}</strong> : <Fragment key={k}>{part}</Fragment>;
  });
}

export default function RichText({ text }) {
  const blocks = [];
  let list = [];
  let ordered = false;
  const flush = (k) => {
    if (!list.length) return;
    const items = list.map((item, i) => <li key={i}>{inline(item, `li${k}-${i}`)}</li>);
    blocks.push(ordered
      ? <ol key={`ol${k}`} className="my-1 space-y-0.5" style={{ listStyleType: "decimal", paddingInlineStart: "1.25rem" }}>{items}</ol>
      : <ul key={`ul${k}`} className="my-1 space-y-0.5" style={{ listStyleType: "disc", paddingInlineStart: "1.25rem" }}>{items}</ul>);
    list = [];
  };
  String(text || "").split("\n").forEach((raw, i) => {
    const bullet = /^\s*(?:[-*•])\s+(.*)$/.exec(raw);
    const numbered = /^\s*\d{1,2}[.)]\s+(.*)$/.exec(raw);
    const item = bullet || numbered;
    if (item) {
      if (list.length && ordered !== !!numbered) flush(i);
      ordered = !!numbered;
      list.push(item[1]);
      return;
    }
    flush(i);
    const heading = /^#{1,3}\s+(.+)$/.exec(raw.trim());
    if (heading) { blocks.push(<p key={`h${i}`} className="mt-1 font-semibold">{inline(heading[1], `h${i}`)}</p>); return; }
    if (raw.trim()) blocks.push(<p key={`p${i}`} className="break-words">{inline(raw, `p${i}`)}</p>);
  });
  flush("end");
  return <div className="space-y-1.5">{blocks}</div>;
}
