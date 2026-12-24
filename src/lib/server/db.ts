// Supabase (RED OAK LLC project), server-only, with the secret key.
// The orders table has RLS on and no policies, so only this client can read or write it.
// See supabase/migrations/20261214173806_orders.sql.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PriceKind } from "@/lib/payable";
import { requireSecrets } from "./env";

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = requireSecrets(["SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
  client = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export interface OrderRow {
  id: string;
  stripe_session_id: string;
  stripe_payment_intent: string | null;
  stripe_subscription: string | null;
  stripe_customer: string | null;
  livemode: boolean;
  offer: string;
  division: "ai" | "build";
  price_kind: PriceKind;
  payment_request_id: string | null;
  amount_total: number;
  amount_refunded: number;
  currency: string;
  status: "paid" | "refunded" | "payment_failed";
  email: string | null;
  name: string | null;
  phone: string | null;
  gift_recipient_name: string | null;
  gift_recipient_email: string | null;
  gift_message: string | null;
  welcome_email_at: string | null;
  kit_tagged_at: string | null;
  owner_alerted_at: string | null;
  payment_failed_email_at: string | null;
  /** Delivery leases (claim → send → stamp), supabase/migrations/20261220130000_payment_delivery.sql. */
  welcome_email_started_at: string | null;
  owner_alert_started_at: string | null;
  payment_failed_email_started_at: string | null;
  created_at: string;
}
