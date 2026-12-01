// Contacts never leave the phone as they are. Each email and phone number is
// turned into a one-way fingerprint (SHA-256) first, and only fingerprints
// are compared on the server (people_from_contacts, migration
// 20261202000000_contacts.sql, which makes the email ones the same way).
// Used on the phone and on the server, so both sides fingerprint alike.

export const emailKey = (email: string) => {
  const e = email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? `e:${e}` : null;
};

// The last 9 digits, so a number matches however it was saved: with or
// without the country code, spaces, dashes or a leading 0.
export const phoneDigits = (tel: string) => {
  const d = tel.replace(/\D/g, "");
  return d.length >= 9 && d.length <= 15 ? d.slice(-9) : null;
};
export const phoneKey = (tel: string) => {
  const d = phoneDigits(tel);
  return d ? `p:${d}` : null;
};

export async function fingerprint(key: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
