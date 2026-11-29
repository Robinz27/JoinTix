// The event values both sides use: lib/events.ts (server, DB) and client components such as ticket-panel.tsx
// and the admin event form, which mustn't import the database code.

/** What the site shows; worked out by saleStatus(), never stored */
export type EventStatus = "on-sale" | "selling-fast" | "coming-soon" | "sold-out" | "closed";
/** What หลังบ้าน sets: draft is hidden, closed is shown with sales stopped */
export const PUBLISH_STATES = ["draft", "published", "closed"] as const;
export type PublishState = (typeof PUBLISH_STATES)[number];
/** What a slug may look like (events.slug): lowercase words joined by - */
export const SLUG_PATTERN = "[a-z0-9]+(?:-[a-z0-9]+)*";

/** Most pictures an event may have besides its poster (events.gallery) */
export const MAX_GALLERY = 10;

export const isBuyable = (status: EventStatus) => status === "on-sale" || status === "selling-fast";

/** One line of what was bought: "เสื้อที่ระลึก ไซส์ M", or just the name when the item has no options */
export const merchLabel = ({ name, optionLabel, option }: { name: string; optionLabel: string; option: string }) => [name, option && optionLabel, option].filter(Boolean).join(" ");

/** Where to post an order's merchandise, as typed at the ticket panel */
export type ShippingAddress = { name: string; phone: string; address: string; subdistrict: string; district: string; province: string; postcode: string };

export const EMPTY_ADDRESS: ShippingAddress = { name: "", phone: "", address: "", subdistrict: "", district: "", province: "", postcode: "" };

/** What's wrong with an address, or null. The browser and the server ask the same question */
export function addressProblem(a: ShippingAddress | undefined): string | null {
  if (!a || typeof a !== "object") return "กรอกชื่อผู้รับ";
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const name = text(a?.name);
  if (!name || name.length > 100) return "กรอกชื่อผู้รับ";
  if (!/^0\d{8,9}$/.test(text(a.phone).replace(/[\s-]/g, ""))) return "กรอกเบอร์โทรผู้รับให้ถูกต้อง";
  const address = text(a.address);
  if (!address || address.length > 300) return "กรอกบ้านเลขที่ ถนน หรืออาคาร";
  if (!text(a.subdistrict) || text(a.subdistrict).length > 80) return "กรอกแขวง / ตำบล";
  if (!text(a.district) || text(a.district).length > 80) return "กรอกเขต / อำเภอ";
  if (!text(a.province) || text(a.province).length > 80) return "กรอกจังหวัด";
  if (!/^\d{5}$/.test(text(a.postcode))) return "กรอกรหัสไปรษณีย์ 5 หลัก";
  return null;
}

/** Most parcels one order may be posted as (shirts for friends who live apart) */
export const MAX_PARCELS = 10;

/** One parcel of a posted order, as picked at the ticket panel: where it goes and how many of each option go in it */
export type Parcel = { address: ShippingAddress; items: { variantId: string; quantity: number }[] };

/**
 * What's wrong with how an order's merchandise is split into parcels, or null. Every parcel needs a full address and
 * at least one piece, and together they must hold exactly what was picked (`lines`: option id → how many). The browser
 * and the server ask the same question
 */
export function parcelsProblem(parcels: unknown, lines: { variantId: string; quantity: number }[]): string | null {
  if (!Array.isArray(parcels) || parcels.length === 0) return "เพิ่มที่อยู่จัดส่ง";
  if (parcels.length > MAX_PARCELS) return `ส่งได้สูงสุด ${MAX_PARCELS} ที่อยู่ต่อคำสั่งซื้อ`;
  const picked = new Map(lines.map((l) => [l.variantId, l.quantity]));
  const packed = new Map<string, number>();
  for (const [i, p] of (parcels as Parcel[]).entries()) {
    const which = parcels.length > 1 ? ` (กล่องที่ ${i + 1})` : "";
    const address = addressProblem(p?.address);
    if (address) return `${address}${which}`;
    if (!Array.isArray(p.items) || p.items.length === 0) return `เลือกสินค้าที่จะส่งไปกล่องนี้${which}`;
    for (const item of p.items) {
      if (!picked.has(item?.variantId) || !Number.isInteger(item.quantity) || item.quantity < 1) return `จำนวนสินค้าในกล่องไม่ถูกต้อง${which}`;
      packed.set(item.variantId, (packed.get(item.variantId) ?? 0) + item.quantity);
    }
    if (new Set(p.items.map((item) => item.variantId)).size !== p.items.length) return `สินค้าในกล่องซ้ำกัน${which}`;
  }
  for (const [variantId, quantity] of picked)
    if ((packed.get(variantId) ?? 0) !== quantity) return (packed.get(variantId) ?? 0) < quantity ? "ยังมีสินค้าที่ไม่ได้จัดลงกล่อง" : "จัดสินค้าลงกล่องเกินจำนวนที่เลือก";
  return null;
}

/** The address on one line, for the checkout, the email and the label */
export const addressLine = (a: Pick<ShippingAddress, "address" | "subdistrict" | "district" | "province" | "postcode">) => [a.address, a.subdistrict, a.district, a.province, a.postcode].join(" ");

/** Who a ticket is for, as the buyer types it at checkout */
export type Attendee = { firstName: string; lastName: string; email: string };

export const EMPTY_ATTENDEE: Attendee = { firstName: "", lastName: "", email: "" };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What's wrong with the attendees typed for an order of `quantity` tickets, or null. The browser and the server ask the same */
export function attendeesProblem(list: unknown, quantity: number): string | null {
  if (!Array.isArray(list) || list.length !== quantity) return "กรอกข้อมูลผู้เข้างานให้ครบทุกใบ";
  for (const [i, a] of list.entries()) {
    const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
    const which = quantity > 1 ? ` (บัตรใบที่ ${i + 1})` : "";
    if (!text(a?.firstName) || text(a.firstName).length > 80) return `กรอกชื่อผู้เข้างาน${which}`;
    if (!text(a.lastName) || text(a.lastName).length > 80) return `กรอกนามสกุลผู้เข้างาน${which}`;
    if (!EMAIL.test(text(a.email)) || text(a.email).length > 200) return `กรอกอีเมลผู้เข้างานให้ถูกต้อง${which}`;
  }
  return null;
}

/** "สมชาย ใจดี", or the email when no name was given */
export const attendeeName = (a: Attendee) => [a.firstName, a.lastName].filter(Boolean).join(" ") || a.email;
