// "Your free Red Oak account is ready" email, sent after a Clarity Call booking (D24).
// TODO(copy): placeholder wording until the owner approves the copy deck in 09 Agent Inbox.
// TODO: share one branded layout with the welcome email (feat/payments-deliver) after both merge.

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function accountEmail({ name, link, created }: { name?: string | null; link: string; created: boolean }) {
  const first = name?.trim().split(/\s+/)[0] || "there";
  const subject = created ? "Your call is booked. Your free Red Oak account is ready" : "Your call is booked. Sign in to Red Oak";
  const intro = created
    ? "Thanks for booking your free AI Clarity Call. We made you a free Red Oak account with the email you booked with, so you can start the first lesson before we talk."
    : "Thanks for booking your free AI Clarity Call. You already have a Red Oak account: sign in to pick up where you left off.";
  const text = [
    `Hi ${first},`,
    intro, // TODO(copy)
    `Sign in (the link works once and expires in 1 hour): ${link}`,
    "You'll choose a password when you open it. Next time, sign in at https://www.redoakllc.tech/portal/login.",
    "Didn't book a call? You can ignore this email.",
    "Giancarlo at Red Oak",
  ].join("\n\n");

  const html = `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:0;background:#F7F6F4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F6F4;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-top:4px solid #D81E2C;font-family:Inter,Arial,Helvetica,sans-serif;color:#17161A;font-size:16px;line-height:1.55">
<tr><td style="padding:28px 32px 8px"><img src="https://www.redoakllc.tech/assets/logo-mark.png" width="40" height="40" alt="Red Oak" style="display:block;border:0"></td></tr>
<tr><td style="padding:8px 32px 0">
<p style="margin:0 0 16px">Hi ${esc(first)},</p>
<p style="margin:0 0 24px">${esc(intro)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#D81E2C;border-radius:6px">
<a href="${esc(link)}" style="display:inline-block;padding:14px 22px;color:#ffffff;text-decoration:none;font-weight:600;font-family:Archivo,Arial,Helvetica,sans-serif">Sign in to Red Oak</a>
</td></tr></table>
<p style="margin:16px 0 0;font-size:14px;color:#55525A">The link works once and expires in 1 hour. You'll choose a password when you open it.</p>
<p style="margin:24px 0 0;font-size:14px;color:#55525A">Didn't book a call? You can ignore this email.</p>
<p style="margin:24px 0 28px">Giancarlo at Red Oak</p>
</td></tr></table>
<p style="margin:16px 0 0;font-family:Inter,Arial,sans-serif;font-size:12px;color:#55525A">Red Oak Tech LLC · redoakllc.tech</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}
