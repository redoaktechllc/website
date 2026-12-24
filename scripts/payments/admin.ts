// The owner's payment tools: `npm run payments -- <command>`. Guide: docs/runbooks/payments.md.
// Talks to /api/payments/admin on the live site. Needs PAYMENTS_ADMIN_SECRET in the environment.
// PAYMENTS_URL points it at a preview or localhost instead.
import { parseArgs } from "node:util";
import { payables } from "../../src/lib/payable.ts";

const HELP = `npm run payments -- <command>

  items                                       everything you can charge for
  link --item <slug> --email <client email>   make a private pay link to send yourself
       [--name "Jane Doe"] [--part deposit|full|installment] [--pricing full|founding]
       [--amount 6500]     quoted total in dollars (custom builds and team training)
       [--audit-credit]    take a paid Audit off a Sprint
       [--days 14]         how long the link works
  final --deposit <link id>                   the other 50%, once the deposit is paid
  links                                       the last 50 links and their status
  void --id <link id>                         cancel an unpaid link
  revenue --month 2027-01                     money in, by division and offer
  reconcile [--days 7]                        compare with Stripe and finish anything missed
  exceptions                                  paid sessions we couldn't match
  resolve --session <id> --item <slug> --kind <full|founding|deposit|final|installment>`;

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    item: { type: "string" }, email: { type: "string" }, name: { type: "string" }, part: { type: "string" }, pricing: { type: "string" },
    amount: { type: "string" }, "audit-credit": { type: "boolean" }, days: { type: "string" }, deposit: { type: "string" }, id: { type: "string" },
    month: { type: "string" }, session: { type: "string" }, kind: { type: "string" },
  },
});
const command = positionals[0];
const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 ? 2 : 0 })}`;

if (command === "items") {
  for (const p of payables) console.log(`${p.slug.padEnd(18)} ${usd(p.full * 100).padStart(7)}${p.founding ? ` (founding ${usd(p.founding * 100)})` : ""}  ${p.parts.join(" | ")}  ${p.name}`);
  process.exit(0);
}
const actions: Record<string, string> = { link: "link", final: "link", links: "links", void: "void", revenue: "revenue", reconcile: "reconcile", exceptions: "exceptions", resolve: "resolve" };
if (!command || !actions[command]) {
  console.log(HELP);
  process.exit(command ? 1 : 0);
}
if (command === "final" && !v.deposit) {
  console.error("final needs --deposit <link id>");
  process.exit(1);
}
const secret = process.env.PAYMENTS_ADMIN_SECRET;
if (!secret) {
  console.error("Set PAYMENTS_ADMIN_SECRET first (docs/runbooks/payments.md).");
  process.exit(1);
}

const base = (process.env.PAYMENTS_URL ?? "https://www.redoakllc.tech").replace(/\/$/, "");
const res = await fetch(`${base}/api/payments/admin`, {
  method: "POST",
  headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
  body: JSON.stringify({
    action: actions[command],
    item: v.item, email: v.email, name: v.name, part: v.part, pricing: v.pricing,
    amount: v.amount === undefined ? undefined : Number(v.amount),
    auditCredit: v["audit-credit"],
    days: v.days === undefined ? undefined : Number(v.days),
    depositId: v.deposit, id: v.id, month: v.month, session: v.session, kind: v.kind,
  }),
});
const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: any; error?: string; detail?: string };
if (!data.ok) {
  console.error(`Error: ${data.error ?? res.status}${data.detail ? ` (${data.detail})` : ""}`);
  process.exit(1);
}

const link = (r: any) =>
  `${r.test ? "[TEST] " : ""}${r.item} ${r.part} ${usd(r.amount_cents)}${r.then_cents ? ` then ${usd(r.then_cents)}/mo` : ""}  ${r.status}  ${r.email}\n  ${r.url}\n  id ${r.id}, expires ${r.expires_at.slice(0, 10)}${r.warning ? `\n  ${r.warning}` : ""}`;
if (command === "link" || command === "final" || command === "void") console.log(link(data.result));
else if (command === "links") console.log(data.result.map(link).join("\n") || "No links yet.");
else if (command === "revenue") {
  const { rows, month, test, truncated } = data.result;
  console.log(`${month}${test ? " [TEST]" : ""}, before Stripe fees`);
  for (const r of rows) console.log(`  ${r.division.padEnd(6)} ${r.offer.padEnd(18)} ${String(r.payments).padStart(3)} payments  ${usd(r.net_cents)}${r.refunded_cents ? ` (after ${usd(r.refunded_cents)} refunded)` : ""}`);
  console.log(`  Total ${usd(rows.reduce((n: number, r: any) => n + r.net_cents, 0))}${truncated ? "  (more than 1000 payments: incomplete)" : ""}`);
} else console.log(JSON.stringify(data.result, null, 2));
