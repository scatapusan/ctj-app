import crypto from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"
import { isWeakPin, UNSET_PIN } from "@/lib/pin"

/**
 * Checking and issuing PINs. Server only: this reads the stored value.
 *
 * The comparison itself happens in the database (verify_pin), which knows how
 * to compare hashed PINs once 20261225090000_pin_and_access_security.sql has
 * been applied and plain ones until then.
 */

export type PinCheck = "ok" | "wrong" | "unset" | "error"

export async function verifyPinServer(
  supabase: SupabaseClient,
  memberId: string,
  pin: string,
): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("verify_pin", { p_member_id: memberId, p_pin: pin })
  if (error) {
    console.error("verify_pin error:", error.message)
    return null
  }
  return data === true
}

/** `unset` whatever was typed: someone without a PIN has to choose one first. */
export async function checkPin(supabase: SupabaseClient, memberId: string, pin: string): Promise<PinCheck> {
  const { data, error } = await supabase.from("members").select("pin").eq("id", memberId).maybeSingle()
  if (error) {
    console.error("pin lookup error:", error.message)
    return "error"
  }
  if ((data as { pin?: string } | null)?.pin === UNSET_PIN) return "unset"
  const ok = await verifyPinServer(supabase, memberId, pin)
  if (ok === null) return "error"
  return ok ? "ok" : "wrong"
}

/** A PIN to hand to someone who forgot theirs. Random, and never an easy one. */
export function randomPin(length = 4): string {
  for (;;) {
    const pin = Array.from({ length }, () => crypto.randomInt(10)).join("")
    if (!isWeakPin(pin)) return pin
  }
}
