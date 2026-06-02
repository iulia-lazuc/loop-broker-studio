/** Strip everything except digits — use for wa.me links. */
export function phoneForWa(phone: string | null | undefined): string {
  return (phone ?? "").replace(/[^\d]/g, "");
}

/** Normalise to +E.164-style display and tel: links. */
export function phoneDisplay(phone: string | null | undefined): string {
  const digits = phoneForWa(phone);
  return digits ? `+${digits}` : "";
}
