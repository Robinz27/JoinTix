# JoinTix — Sequence diagrams

สรุปการทำงานหลักของระบบตามโค้ดจริง (ณ 2026-11-16) เขียนด้วย Mermaid
GitHub แสดงเป็นรูปให้เอง ไฟล์ PNG (ความละเอียด 2 เท่า) อยู่ในโฟลเดอร์ [`sequence-diagrams/`](./sequence-diagrams/)
แก้โค้ดในไฟล์นี้แล้วรูป PNG ไม่อัปเดตเอง ให้วางโค้ดที่ https://mermaid.live แล้ว export ใหม่

| # | Flow | โค้ดหลัก |
|---|---|---|
| 1 | สมัครสมาชิก + ยืนยันอีเมล | `app/actions/auth.ts`, `lib/auth.ts` (Better Auth) |
| 2 | ซื้อบัตร (ล็อกบัตร 15 นาที) | `app/actions/orders.ts` → `holdTickets()` ใน `lib/orders.ts` |
| 3 | ชำระเงิน: แนบสลิป + ตรวจอัตโนมัติ + ออกบัตร + ส่งอีเมล | `submitSlip()` ใน `lib/payments.ts`, `issueOrder()`, `lib/outbox.ts` |
| 4 | ทีมงานตรวจสลิป | `approvePayment()` / `rejectPayment()` ใน `lib/payments.ts` |
| 5 | สแกนบัตรเข้างาน | `scanAtDoor()` / `admitAtDoor()` ใน `lib/checkins.ts` |
| 6 | เติมโทเคน + ใช้โทเคนที่ร้านค้า | `topUp()` / `sell()` ใน `lib/shops.ts` |

ทุก flow ที่เปลี่ยนข้อมูลเขียนประวัติลง `audit_logs` ใน `db.batch` เดียวกัน (`lib/audit.ts`) ในรูปจึงไม่ได้วาดแยก

---

## 1. สมัครสมาชิก + ยืนยันอีเมล

ยืนยันอีเมลไม่บังคับตอนสมัคร แต่ต้องยืนยันก่อนซื้อบัตร

```mermaid
sequenceDiagram
    autonumber
    actor U as ลูกค้า
    participant B as เบราว์เซอร์
    participant S as Next.js server
    participant A as Better Auth
    participant DB as Neon Postgres
    participant M as อีเมล (Gmail SMTP / Resend)

    U->>B: กรอกชื่อ อีเมล เบอร์ รุ่น รหัสผ่าน ที่ /register
    B->>S: server action signUp
    S->>A: สร้างบัญชี
    A->>DB: insert user + account + session
    S->>DB: audit auth.signup
    S-->>B: ตั้ง cookie session แล้วพาเข้าเว็บ

    Note over U,M: ภายหลัง ตอนจะซื้อบัตร (ยังไม่ยืนยันอีเมล)
    B->>S: ขอรหัสยืนยัน (emailOTP)
    S->>A: สร้างรหัส 6 หลัก อายุ 10 นาที
    A->>DB: insert verification
    S->>M: ส่งรหัสทางอีเมล
    M-->>U: อีเมลรหัส 6 หลัก
    U->>B: กรอกรหัส
    B->>S: ยืนยันรหัส
    alt รหัสถูก
        S->>DB: update user.emailVerified = true
        S-->>B: ซื้อบัตรต่อได้
    else ผิด (ได้ไม่เกิน 5 ครั้ง) หรือหมดอายุ
        S-->>B: แจ้งให้ลองใหม่ / ขอรหัสใหม่
    end
```

---

## 2. ซื้อบัตร (ล็อกบัตร 15 นาที)

กันขายเกินด้วย SQL คำสั่งเดียว: เพิ่ม `ticket_zones.sold` เฉพาะเมื่อยังมีที่และไม่เกินจำกัดต่อบัญชี แล้วสร้าง order ในคำสั่งเดียวกัน
`idempotency_key` กันกดปุ่มซ้ำแล้วได้สองคำสั่งซื้อ

```mermaid
sequenceDiagram
    autonumber
    actor U as ลูกค้า
    participant B as เบราว์เซอร์ (ticket-panel)
    participant S as Server action startCheckout
    participant O as lib/orders.ts holdTickets
    participant DB as Neon Postgres

    U->>B: เลือกโซน จำนวน สินค้า วิธีรับสินค้า แล้วกด "ซื้อบัตร"
    B->>S: startCheckout(slug, zoneId, quantity, merch, delivery, key)
    S->>S: เช็ก session และ emailVerified
    alt ยังไม่ล็อกอิน / ยังไม่ยืนยันอีเมล
        S-->>B: error ให้ล็อกอินหรือยืนยันอีเมลก่อน
    end
    S->>O: holdTickets(...)
    O->>DB: releaseExpired() คืนบัตรของ order ที่หมดเวลา
    O->>DB: หา order จาก idempotency_key
    alt กดซ้ำ (key เดิม)
        O-->>S: คืน orderId เดิม
    end
    O->>DB: อ่าน event + zones + merch แล้วเช็กสถานะขาย และจำกัดต่อบัญชี
    O->>DB: db.batch (transaction เดียว)
    Note right of DB: 1) UPDATE ticket_zones SET sold = sold + n<br/>WHERE sold + n <= capacity และไม่เกินจำกัดต่อบัญชี<br/>2) INSERT orders (pending, expires_at = now + 15 นาที)<br/>3) INSERT order_items + เพิ่ม merch_variants.sold<br/>4) INSERT order_shipments (ถ้าจัดส่ง)<br/>5) INSERT audit_logs order.create
    alt ล็อกสำเร็จ
        DB-->>O: orderId
        O-->>S: ok
        S->>S: updateTag("events") จำนวนที่เหลือในหน้าเว็บอัปเดต
        S-->>B: redirect /checkout/{orderId}
    else บัตรหมด / เกินจำกัด / สินค้าหมด (CHECK ล้มทั้งชุด)
        DB-->>O: ไม่มีแถว / constraint error
        O-->>S: ข้อความบอกสาเหตุ
        S-->>B: แสดง error
    end

    Note over U,DB: ถ้าไม่จ่ายภายใน 15 นาที ครั้งถัดไปที่มีคน releaseExpired()<br/>order เป็น expired แล้วคืน sold ของโซนและสินค้า
```

---

## 3. ชำระเงิน: แนบสลิป → ตรวจ → ออกบัตร → ส่งอีเมล

ไม่ใช้ payment gateway หน้า checkout แสดง QR พร้อมเพย์ใส่ยอดให้ ลูกค้าโอนแล้วแนบสลิป
แต่ละงานตั้งวิธีตรวจได้: **อัตโนมัติ (Slip2Go)** หรือ **ทีมงานตรวจเอง**

```mermaid
sequenceDiagram
    autonumber
    actor U as ลูกค้า
    participant B as เบราว์เซอร์ /checkout/[id]
    participant P as มือถือ /pay/[token]
    participant S as Server (lib/payments.ts submitSlip)
    participant G as Slip2Go API
    participant DB as Neon Postgres
    participant X as Outbox (lib/outbox.ts)
    participant M as อีเมล

    B->>DB: อ่าน order (นับถอยหลัง 15 นาที)
    U->>B: กรอกชื่อ นามสกุล อีเมล ผู้เข้างานทุกใบ
    B->>S: saveCheckoutAttendees ลง orders.attendees
    B-->>U: แสดง QR พร้อมเพย์ (lib/promptpay.ts ใส่ยอดให้)
    U->>U: โอนเงินด้วยแอปธนาคาร

    alt แนบจากเครื่องนี้
        U->>B: เลือกรูปสลิป
        B->>B: อ่าน QR บนสลิป (lib/slip-qr.ts)
        B->>S: sendSlip(orderId, รูป + QR)
    else แนบผ่านมือถือ
        B->>S: openPhoneSlip ได้ token (อายุ 10 นาที ใช้ครั้งเดียว เก็บในหน่วยความจำ)
        B-->>U: แสดง QR ลิงก์ /pay/{token}
        U->>P: สแกนด้วยมือถือ แล้วเลือกรูปสลิป
        P->>S: sendSlipFromPhone(token, รูป + QR)
        loop ทุกไม่กี่วินาที
            B->>S: checkoutStatus(orderId)
        end
    end

    S->>DB: releaseExpired() แล้วเช็กว่า order ยัง pending และกรอกผู้เข้างานครบ
    S->>S: เก็บรูปที่ storage/uploads/images/slips (ไม่เปิดสาธารณะ)
    S->>DB: QR hash นี้เคยใช้จ่ายไปแล้วหรือยัง
    alt สลิปซ้ำ
        S->>DB: insert payments (rejected)
        S-->>B: "สลิปนี้ถูกใช้ชำระไปแล้ว"
    end

    opt งานตั้งตรวจอัตโนมัติ และมี SLIP2GO_KEY และอ่าน QR ได้
        S->>G: checkSlip(qr, เลขพร้อมเพย์ของงาน)
        G-->>S: ผลจากธนาคาร (เลขอ้างอิง ยอด ผู้โอน เวลา)
    end

    alt บัญชีผู้รับผิด / สลิปปลอม (final)
        S->>DB: insert payments (rejected)
        S-->>B: ปฏิเสธทันที ให้แนบใหม่ (order ยัง pending)
    else ตรวจผ่าน ยอดครบ เวลาโอนหลังสร้าง order
        S->>DB: db.batch: insert payments (review) + orders → review
        S->>DB: issueOrder() db.batch เดียว
        Note right of DB: orders → paid<br/>INSERT tickets ใบละแถว (code + secret ของ QR)<br/>INSERT token_transactions โทเคนต่อใบ<br/>INSERT outbox ticket_email (+ attendee_ticket_email)<br/>payments → approved (api)<br/>audit order.pay
        S-->>B: paid ไปหน้าบัตรของฉัน
        S->>X: after() processOutbox() หลังตอบเบราว์เซอร์แล้ว
        X->>DB: ดึงงานที่ยังไม่ส่ง
        X->>M: อีเมลบัตรทุกใบถึงคนซื้อ + อีเมล QR ใบของตัวเองถึงผู้เข้างานแต่ละคน
        X->>DB: ทำเครื่องหมายว่าส่งแล้ว (ล้มเหลวลองใหม่ได้)
    else ตรวจไม่ได้ / ยอดไม่พอ / งานตั้งให้ทีมงานตรวจ
        S->>DB: db.batch: insert payments (review) + orders → review (หยุดนับเวลา)
        S-->>B: "ส่งสลิปแล้ว รอทีมงานตรวจ" ไปต่อ flow 4
    end
```

---

## 4. ทีมงานตรวจสลิป `/admin/payments`

ต้องมีสิทธิ์ `payments.review`

```mermaid
sequenceDiagram
    autonumber
    actor T as ทีมงาน (payments.review)
    participant B as เบราว์เซอร์ /admin/payments
    participant S as Server (lib/payments.ts)
    participant DB as Neon Postgres
    participant X as Outbox
    actor U as ลูกค้า

    T->>B: เปิดคิวสลิปที่รอตรวจ
    B->>S: listPayments(review)
    S->>DB: payments + orders + รูปสลิป (/admin/slips/...)
    S-->>B: รูปสลิป ยอดที่ต้องจ่าย ข้อมูลจากธนาคาร เหตุผลที่ส่งเข้าคิว

    alt อนุมัติ (กดสองครั้ง)
        T->>B: อนุมัติ
        B->>S: approveSlip(paymentId) ผ่าน requirePermission
        S->>DB: issueOrder() orders → paid + tickets + tokens + outbox<br/>+ payments → approved (admin) + audit
        S->>X: processOutbox()
        X-->>U: อีเมลบัตร + QR
    else ปฏิเสธ แล้วให้แนบใหม่
        T->>B: ใส่เหตุผล เลือก "ให้แนบใหม่"
        B->>S: rejectSlip(paymentId, เหตุผล, retry)
        S->>DB: payments → rejected
        S->>DB: orders → pending, expires_at = now + 15 นาที (บัตรยังล็อกอยู่)
        U->>U: เห็นเหตุผลในหน้า checkout แล้วแนบสลิปใหม่ (กลับไป flow 3)
    else ปฏิเสธ แล้วยกเลิกคำสั่งซื้อ
        T->>B: ใส่เหตุผล เลือก "ยกเลิก"
        B->>S: rejectSlip(paymentId, เหตุผล, cancel)
        S->>DB: payments → rejected + releaseOrder() orders → cancelled<br/>คืน sold ของโซนและสินค้า ลบที่อยู่จัดส่ง
    end
```

---

## 5. สแกนบัตรเข้างาน `/admin/scan`

ต้องมีสิทธิ์ `door.scan` โหมด kiosk ทำขั้น "ให้เข้างาน" ให้เองเมื่อบัตรถูกต้อง

```mermaid
sequenceDiagram
    autonumber
    actor U as ผู้เข้างาน
    actor T as ทีมงานประตู (door.scan)
    participant B as เบราว์เซอร์ /admin/scan (กล้อง + jsQR)
    participant S as Server (lib/checkins.ts)
    participant DB as Neon Postgres

    T->>B: เลือกงานของประตูนี้
    U->>T: ยื่น QR บัตร (จาก /tickets หรืออีเมล)
    B->>B: อ่าน QR จากกล้อง (หรือพิมพ์รหัสบัตร)
    B->>S: scanTicket(scanned, doorEventId)
    S->>DB: lookupTicket() บัตร + ผู้เข้างาน + ผู้ซื้อ + โซน + โทเคน
    S->>DB: insert scan_logs + audit ticket.scan (ไม่เก็บ secret ของ QR)
    S-->>B: ผล: valid / used / wrong_event / void / not_found
    alt valid (หรือ used แต่งานเปิดให้กลับเข้างานซ้ำ)
        T->>B: กด "ให้เข้างาน" (kiosk กดให้เอง)
        B->>S: admitTicket(ticketId, scanned, doorEventId)
        S->>DB: checkIn() UPDATE tickets SET status = used<br/>WHERE status = valid (ใช้ได้ครั้งเดียว)
        S->>DB: insert scan_logs admitted + audit ticket.admit / ticket.reenter
        S-->>B: ผ่าน (สีเขียว + เสียง) ตัวนับ "เข้างานแล้ว X / Y" เพิ่ม
    else used / wrong_event / void / not_found
        S-->>B: แจ้งเตือนสีแดง ไม่ให้เข้า
    end

    opt เช็กอินผิดคน
        T->>B: ยกเลิกการเช็กอิน
        B->>S: undoAdmit(ticketId)
        S->>DB: tickets → valid + scan_logs + audit
    end
```

---

## 6. เติมโทเคน + ใช้โทเคนที่ร้านค้า

บัตรแต่ละใบเป็นกระเป๋าโทเคนของตัวเอง (`token_transactions.ticket_id`) ใช้ QR เดียวกับบัตรเข้างาน
การหักโทเคนต้องผ่าน `lib/shops.ts` เท่านั้น เพราะล็อก advisory ต่อบัตร กันสองร้านตัดโทเคนก้อนเดียวกันพร้อมกัน

```mermaid
sequenceDiagram
    autonumber
    actor U as ผู้เข้างาน
    actor T as ทีมงานเติมโทเคน
    actor K as พนักงานร้าน
    participant S as Server (lib/shops.ts)
    participant DB as Neon Postgres

    Note over U,DB: เติมโทเคน /admin/tokens
    U->>T: จ่ายเงินสด / โอน + ยื่น QR บัตร
    T->>S: findForTopUp(scanned, eventId)
    S->>DB: หาบัตร + ยอดโทเคนของใบนั้น
    S-->>T: ชื่อ + ยอดคงเหลือ
    T->>S: topUpTokens(จำนวนเงินบาท → โทเคน ตามราคาโทเคนของงาน, สลิปถ้ามี)
    S->>DB: db.batch: advisory lock ต่อบัตร<br/>+ INSERT token_transactions (+) + audit
    S-->>T: ยอดใหม่ + เงินทอน (ถ้ามีเศษ)

    Note over U,DB: ใช้โทเคนที่ร้าน /admin/till หรือ /shop/[id]/till
    K->>K: เลือกเมนู (ร้านเมนูเดียวข้ามขั้นนี้)
    U->>K: ยื่น QR บัตร
    K->>S: chargeAtTill(shopId, scanned, รายการ, key)
    S->>DB: เช็กร้านเปิด เมนูยังขาย หาบัตรในงานของร้าน
    S->>DB: db.batch (transaction เดียว)
    Note right of DB: 1) pg_advisory_xact_lock ต่อบัตร<br/>2) INSERT shop_sales WHERE ยอดคงเหลือ >= ราคา<br/>   ON CONFLICT (idempotency_key) DO NOTHING<br/>3) INSERT shop_sale_items<br/>4) INSERT token_transactions (-)<br/>5) audit sale.create
    alt โทเคนพอ
        S-->>K: ตัดแล้ว + ยอดคงเหลือ
    else โทเคนไม่พอ
        S-->>K: "โทเคนไม่พอ บัตรใบนี้มี X ต้องใช้ Y"
    else กดซ้ำ (key เดิม)
        S-->>K: ผลของรายการเดิม ไม่ตัดซ้ำ
    end

    opt ยกเลิกรายการ
        K->>S: voidAtTill(saleId)
        S->>DB: ทำเครื่องหมาย void + INSERT token_transactions (+) คืนโทเคน
    end
```
