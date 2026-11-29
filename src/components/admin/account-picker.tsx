"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Cancel01Icon, Loading03Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { findShopPeople, type ShopPerson } from "@/app/actions/shops";
import { input } from "@/components/admin/ui";
import { Icon } from "@/components/icon";

// The account picker of เพิ่มเจ้าของร้าน / เพิ่มพนักงาน (components/admin/shop-forms.tsx): type a name, email or phone,
// pick from the list. Each person shows their name, email, the last 4 digits of their phone, and tags: หลังบ้าน
// role, what they already are at this shop, other shops of the same event. Whoever already has `role` here can't be
// picked again. The pick is sent as `email`, the way addShopStaff takes it.

const ROLE = { owner: "เจ้าของร้านนี้", staff: "พนักงานร้านนี้" } as const;

export function AccountPicker({ shopId, role, id }: { shopId: string; role: "owner" | "staff"; id: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ShopPerson[]>([]);
  const [picked, setPicked] = useState<ShopPerson | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const q = query.trim();

  // Ask once the typing pauses; an answer for an older query is ignored
  useEffect(() => {
    if (picked || q.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      const found = await findShopPeople(shopId, q).catch(() => []);
      if (!current) return;
      setResults(found);
      setActive(Math.max(0, found.findIndex((p) => p.here !== role)));
      setLoading(false);
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, picked, shopId, role]);

  // A click anywhere else closes the list
  useEffect(() => {
    const close = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const shown = q.length >= 2 ? results : [];
  const choose = (person: ShopPerson) => {
    if (person.here === role) return;
    setPicked(person);
    setOpen(false);
  };

  if (picked)
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5">
        <input type="hidden" name="email" value={picked.email} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-foreground">{picked.name}</p>
          <p className="truncate text-2xs text-muted-foreground">{picked.email}</p>
        </div>
        <button
          type="button"
          aria-label="เลือกคนอื่น"
          onClick={() => {
            setPicked(null);
            setQuery("");
            setResults([]);
            requestAnimationFrame(() => field.current?.focus());
          }}
          className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <Icon icon={Cancel01Icon} className="size-4" />
        </button>
      </div>
    );

  return (
    <div ref={box} className="min-w-0 flex-1">
      <div className="relative">
      <Icon icon={loading ? Loading03Icon : Search01Icon} className={`pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground ${loading ? "animate-spin" : ""}`} />
      <input
        ref={field}
        id={id}
        role="combobox"
        aria-expanded={open && q.length >= 2}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder="พิมพ์ชื่อ อีเมล หรือเบอร์โทร"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || shown.length === 0) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i + (e.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (shown[active]) choose(shown[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className={`${input} w-full pl-9`}
      />
      </div>
      {open && q.length >= 2 && (
        // In the flow, not floating: the panels around it clip what overflows them
        <ul id={listId} role="listbox" className="mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-sm">
          {shown.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">{loading ? "กำลังค้นหา…" : "ไม่พบบัญชี ให้เขาสมัครสมาชิกก่อน"}</li>
          ) : (
            shown.map((person, i) => {
              const taken = person.here === role;
              return (
                <li
                  key={person.id}
                  role="option"
                  aria-selected={i === active}
                  aria-disabled={taken}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => choose(person)}
                  onMouseEnter={() => setActive(i)}
                  className={`rounded-lg px-3 py-2 ${taken ? "cursor-not-allowed opacity-50" : "cursor-pointer"} ${i === active && !taken ? "bg-secondary" : ""}`}
                >
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground">
                    <span className="truncate">{person.name}</span>
                    {person.staffRole && <Tag>{person.staffRole}</Tag>}
                    {person.here && <Tag strong>{ROLE[person.here]}</Tag>}
                  </p>
                  <p className="truncate text-2xs text-muted-foreground">
                    {person.email}
                    {person.phoneEnd && ` · เบอร์ลงท้าย ${person.phoneEnd}`}
                  </p>
                  {person.otherShops.length > 0 && <p className="truncate text-2xs text-muted-foreground">อยู่ร้าน {person.otherShops.join(", ")} ในงานนี้ด้วย</p>}
                  {taken && <p className="text-2xs text-muted-foreground">เป็น{ROLE[role]}อยู่แล้ว</p>}
                  {person.here === "staff" && role === "owner" && <p className="text-2xs text-muted-foreground">เลือกแล้วจะเปลี่ยนจากพนักงานเป็นเจ้าของร้าน</p>}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

function Tag({ strong, children }: { strong?: boolean; children: React.ReactNode }) {
  return <span className={`shrink-0 rounded-full px-1.5 py-px text-2xs ${strong ? "bg-foreground text-background" : "border border-border text-muted-foreground"}`}>{children}</span>;
}
