// Red Oak branded email: table-based HTML that holds up in Gmail, Outlook (Word renderer) and
// Apple Mail/iCloud, plus a matching plain-text part. Inline styles only, no web fonts required
// (Archivo/Inter where installed, then Arial/Helvetica), no background images, 600px max.
//
// Brand: R + oak leaf mark (white R, so it sits on an ink header band; 430×244 → 60×34), paper #F7F6F4, ink #17161A, brand red #D81E2C (CLAUDE.md → Design).
// Every value passed in is escaped here; callers pass plain text.

import { site } from "@/lib/site";

export const LOGO_URL = "https://www.redoakllc.tech/assets/logo-mark.png";

const PAPER = "#F7F6F4";
const INK = "#17161A";
const INK_70 = "#55535B";
const LINE = "#E3DFD9";
const BRAND = "#D81E2C";
const HEADING = "Archivo, 'Arial Black', Arial, Helvetica, sans-serif";
const BODY = "Inter, Arial, Helvetica, sans-serif";

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface BrandedEmail {
  /** Inbox preview line (hidden in the body). */
  preheader: string;
  heading: string;
  /** Paragraphs before the summary. */
  intro: string[];
  /** Label/value rows, e.g. ["Program", "AI Jumpstart"]. */
  summary?: [string, string][];
  /** The ONE next action: a button, or a sentence when there's nothing to click. */
  action: { label: string; href: string; hint?: string } | { text: string };
  /** Paragraphs after the action. */
  outro?: string[];
  signoff?: string;
  /** Small print under the card. */
  footnote?: string;
}

function button(label: string, href: string) {
  const h = esc(href);
  // Bulletproof button: a table cell with the color, so Outlook keeps it.
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:8px 0 8px">
<tr><td align="center" bgcolor="${BRAND}" style="border-radius:8px;background:${BRAND}">
<a href="${h}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:${HEADING};font-size:16px;font-weight:700;line-height:20px;color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a>
</td></tr></table>`;
}

const p = (t: string, extra = "") =>
  `<p style="margin:0 0 16px;font-family:${BODY};font-size:16px;line-height:24px;color:${INK}${extra}">${esc(t)}</p>`;

export function renderBrandedEmail(e: BrandedEmail): { html: string; text: string } {
  const summary = e.summary?.length
    ? `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border-top:1px solid ${LINE}">
${e.summary
  .map(
    ([k, v]) => `<tr>
<td style="padding:10px 12px 10px 0;border-bottom:1px solid ${LINE};font-family:${BODY};font-size:14px;line-height:20px;color:${INK_70};white-space:nowrap;vertical-align:top">${esc(k)}</td>
<td style="padding:10px 0;border-bottom:1px solid ${LINE};font-family:${BODY};font-size:14px;line-height:20px;color:${INK};font-weight:600;text-align:right;vertical-align:top">${esc(v)}</td>
</tr>`,
  )
  .join("\n")}
</table>`
    : "";

  const action =
    "href" in e.action
      ? `${button(e.action.label, e.action.href)}${e.action.hint ? p(e.action.hint, `;font-size:14px;line-height:20px;color:${INK_70};margin-top:8px`) : ""}`
      : `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr>
<td style="border-left:3px solid ${BRAND};padding:4px 0 4px 14px;font-family:${BODY};font-size:16px;line-height:24px;color:${INK};font-weight:600">${esc(e.action.text)}</td>
</tr></table>`;

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(e.heading)}</title>
</head>
<body style="margin:0;padding:0;background:${PAPER};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAPER}">${esc(e.preheader)}</div>
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="${PAPER}" style="background:${PAPER}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
<tr><td bgcolor="${INK}" style="background:${INK};border-radius:12px 12px 0 0;padding:18px 28px">
<table role="presentation" border="0" cellpadding="0" cellspacing="0"><tr>
<td style="vertical-align:middle"><img src="${LOGO_URL}" width="60" height="34" alt="Red Oak" style="display:block;border:0;outline:none;width:60px;height:34px"></td>
<td style="vertical-align:middle;padding-left:12px;font-family:${HEADING};font-size:18px;font-weight:800;letter-spacing:-0.01em;color:#ffffff">Red Oak</td>
</tr></table>
</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-top:4px solid ${BRAND};border-radius:0 0 12px 12px;padding:32px 28px">
<h1 style="margin:0 0 20px;font-family:${HEADING};font-size:26px;line-height:30px;font-weight:800;letter-spacing:-0.02em;color:${INK}">${esc(e.heading)}</h1>
${e.intro.map((t) => p(t)).join("\n")}
${summary}
${action}
${(e.outro ?? []).map((t) => p(t)).join("\n")}
${e.signoff ? p(e.signoff, ";margin-bottom:0") : ""}
</td></tr>
<tr><td style="padding:20px 4px 0;font-family:${BODY};font-size:12px;line-height:18px;color:${INK_70}">
${e.footnote ? `${esc(e.footnote)}<br><br>` : ""}${esc(site.legalName)} · ${esc(site.serviceArea)}<br>
<a href="mailto:${esc(site.email)}" style="color:${INK_70}">${esc(site.email)}</a> · <a href="${esc(site.phoneHref)}" style="color:${INK_70}">${esc(site.phoneDisplay)}</a>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    e.heading,
    "",
    ...e.intro.flatMap((t) => [t, ""]),
    ...(e.summary?.length ? [...e.summary.map(([k, v]) => `${k}: ${v}`), ""] : []),
    ...("href" in e.action ? [`${e.action.label}: ${e.action.href}`, ...(e.action.hint ? [e.action.hint] : []), ""] : [e.action.text, ""]),
    ...(e.outro ?? []).flatMap((t) => [t, ""]),
    ...(e.signoff ? [e.signoff, ""] : []),
    "--",
    ...(e.footnote ? [e.footnote, ""] : []),
    `${site.legalName} · ${site.serviceArea}`,
    `${site.email} · ${site.phoneDisplay}`,
  ].join("\n");

  return { html, text };
}
