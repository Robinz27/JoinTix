"use client";

import { useId } from "react";
import { Cancel01Icon, DeliveryTruck01Icon, MinusSignIcon, PlusSignIcon, Store01Icon } from "@hugeicons/core-free-icons";
import { Icon, type IconSvgElement } from "@/components/icon";
import { EMPTY_ADDRESS, MAX_PARCELS, type Parcel, type ShippingAddress } from "@/lib/event-fields";
import { num } from "@/lib/format";

// How the merchandise reaches the buyer, in the ticket panel: picked up at the event, or posted. Posted, it can go
// to several addresses (shirts for friends who live apart): parcel 1 holds whatever the others don't, and each extra
// parcel takes pieces from it with its own + / −, so the pieces always add up to what was picked. Only shown for an
// event that posts (events.shipping_fee) once something is picked.

const field = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-muted-foreground";

/** One parcel as it's being filled in. `picks` (option id → how many) only counts for parcels after the first */
export type ParcelDraft = { address: ShippingAddress; picks: Record<string, number> };

export const EMPTY_PARCEL: ParcelDraft = { address: EMPTY_ADDRESS, picks: {} };

/** A picked option: its id, its words and how many */
export type PickedLine = { id: string; label: string; quantity: number };

/** What each parcel holds: the extra parcels their picks, the first one the rest (which may go below 0 if the picks no longer fit) */
export function parcelContents(drafts: ParcelDraft[], lines: PickedLine[]): Record<string, number>[] {
  const extra = drafts.slice(1).map((d) => Object.fromEntries(lines.map((l) => [l.id, d.picks[l.id] ?? 0])));
  const first = Object.fromEntries(lines.map((l) => [l.id, l.quantity - extra.reduce((n, p) => n + p[l.id], 0)]));
  return [first, ...extra];
}

/** The parcels as the server takes them (lib/orders.ts holdTickets) */
export function toParcels(drafts: ParcelDraft[], lines: PickedLine[]): Parcel[] {
  return parcelContents(drafts, lines).map((contents, i) => ({
    address: drafts[i].address,
    items: lines.filter((l) => contents[l.id] !== 0).map((l) => ({ variantId: l.id, quantity: contents[l.id] })),
  }));
}

export function DeliveryPicker({
  fee,
  posting,
  onPosting,
  parcels,
  onParcels,
  lines,
}: {
  /** Baht for each parcel */
  fee: number;
  posting: boolean;
  onPosting: (posting: boolean) => void;
  parcels: ParcelDraft[];
  onParcels: (parcels: ParcelDraft[]) => void;
  lines: PickedLine[];
}) {
  const ids = useId();
  const pieces = lines.reduce((n, l) => n + l.quantity, 0);
  // No more parcels than pieces: each needs something in it
  const maxParcels = Math.min(MAX_PARCELS, pieces);
  const contents = parcelContents(parcels, lines);
  const set = (i: number, next: Partial<ParcelDraft>) => onParcels(parcels.map((p, j) => (j === i ? { ...p, ...next } : p)));
  const feeLabel = fee === 0 ? "ส่งฟรี" : `฿${num.format(fee)}${parcels.length > 1 && posting ? ` × ${parcels.length} ที่อยู่` : " ต่อที่อยู่"}`;

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-sm font-medium text-foreground">รับสินค้าแบบไหน</legend>
      <div className="grid grid-cols-2 gap-2">
        <Choice name={ids} icon={Store01Icon} title="รับที่งาน" note="ฟรี" checked={!posting} onChange={() => onPosting(false)} />
        <Choice name={ids} icon={DeliveryTruck01Icon} title="จัดส่ง" note={feeLabel} checked={posting} onChange={() => onPosting(true)} />
      </div>
      {posting && (
        <div className="space-y-3">
          {parcels.map((parcel, i) => (
            <div key={i} className={parcels.length > 1 ? "space-y-3 rounded-xl border border-border p-3" : "space-y-3"}>
              {parcels.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">กล่องที่ {i + 1}</p>
                  {i > 0 && (
                    <button
                      type="button"
                      onClick={() => onParcels(parcels.filter((_, j) => j !== i))}
                      aria-label={`ลบกล่องที่ ${i + 1}`}
                      className="grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <Icon icon={Cancel01Icon} className="size-4" />
                    </button>
                  )}
                </div>
              )}
              <AddressFields id={`${ids}-${i}`} address={parcel.address} onAddress={(address) => set(i, { address })} />
              {parcels.length > 1 && (
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{i === 0 ? "ในกล่องนี้ (สินค้าที่ไม่ได้ส่งไปกล่องอื่น)" : "ส่งอะไรไปกล่องนี้"}</p>
                  {lines.map((line) => {
                    const here = contents[i][line.id];
                    const left = contents[0][line.id];
                    return (
                      <div key={line.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className={`min-w-0 truncate ${here > 0 ? "text-foreground" : "text-muted-foreground"}`}>{line.label}</span>
                        {i === 0 ? (
                          <span className={`shrink-0 tabular-nums ${here < 0 ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>× {here}</span>
                        ) : (
                          <span className="flex shrink-0 items-center gap-1">
                            <Step label={`ลด ${line.label} ในกล่องที่ ${i + 1}`} icon={MinusSignIcon} disabled={here <= 0} onClick={() => set(i, { picks: { ...parcel.picks, [line.id]: here - 1 } })} />
                            <span className="w-6 text-center tabular-nums">{here}</span>
                            <Step label={`เพิ่ม ${line.label} ในกล่องที่ ${i + 1}`} icon={PlusSignIcon} disabled={left <= 0} onClick={() => set(i, { picks: { ...parcel.picks, [line.id]: here + 1 } })} />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          {parcels.length < maxParcels && (
            <button
              type="button"
              onClick={() => onParcels([...parcels, EMPTY_PARCEL])}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm text-foreground transition-colors hover:bg-secondary"
            >
              <Icon icon={PlusSignIcon} className="size-4" />
              ส่งอีกที่อยู่ (เช่น ส่งให้เพื่อน)
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}

function AddressFields({ id, address, onAddress }: { id: string; address: ShippingAddress; onAddress: (address: ShippingAddress) => void }) {
  const input = (key: keyof ShippingAddress, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="min-w-0">
      <label htmlFor={`${id}-${key}`} className="mb-1 block text-xs text-muted-foreground">
        {label}
      </label>
      <input id={`${id}-${key}`} value={address[key]} onChange={(e) => onAddress({ ...address, [key]: e.target.value })} className={field} {...props} />
    </div>
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {input("name", "ชื่อผู้รับ", { autoComplete: "name", maxLength: 100 })}
        {input("phone", "เบอร์โทร", { autoComplete: "tel", inputMode: "tel", maxLength: 15 })}
      </div>
      {input("address", "บ้านเลขที่ ถนน หรืออาคาร", { autoComplete: "street-address", maxLength: 300 })}
      <div className="grid grid-cols-2 gap-2">
        {input("subdistrict", "แขวง / ตำบล", { maxLength: 80 })}
        {input("district", "เขต / อำเภอ", { maxLength: 80 })}
        {input("province", "จังหวัด", { autoComplete: "address-level1", maxLength: 80 })}
        {input("postcode", "รหัสไปรษณีย์", { autoComplete: "postal-code", inputMode: "numeric", maxLength: 5 })}
      </div>
    </>
  );
}

function Step({ label, icon, disabled, onClick }: { label: string; icon: IconSvgElement; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-full border border-border text-foreground transition-colors hover:bg-secondary disabled:opacity-30"
    >
      <Icon icon={icon} className="size-3.5" />
    </button>
  );
}

function Choice({ name, icon, title, note, checked, onChange }: { name: string; icon: IconSvgElement; title: string; note: string; checked: boolean; onChange: () => void }) {
  return (
    <label
      className={`relative flex cursor-pointer items-center gap-2.5 rounded-xl border bg-surface px-3 py-2.5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foreground ${
        checked ? "border-foreground" : "border-border hover:border-muted-foreground"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="sr-only" />
      <Icon icon={icon} className="size-5 shrink-0 text-muted-foreground" />
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{title}</span>
        <span className="block text-xs text-muted-foreground">{note}</span>
      </span>
    </label>
  );
}
