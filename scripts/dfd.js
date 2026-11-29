// Builds docs/dfd-level0.svg and docs/dfd-level1-<n>.svg (one Level 1 picture per Level 0 process), see docs/dfd.md.
// The context diagram (docs/dfd-context.svg) is drawn by hand. Every flow is one-way: a process that reads and writes a
// store gets two arrows, each with its own label.
// Usage: node scripts/dfd.js docs   → writes the SVGs and prints {file: [width, height]} for rendering PNGs.
//
// Layout: the sub-processes stand in one column; every external entity a sub-process talks to is drawn on the left of
// its row and every data store on the right, repeated per row (a repeated entity gets a corner stroke, a repeated store
// an extra bar, as DFD allows) so that flows run nearly level instead of crossing the page.
const fs = require("fs");
const path = require("path");

const ENT = {
  C: ["ลูกค้า", "ผู้ซื้อบัตร / สินค้า"],
  S: ["ทีมงาน", "ผู้ดูแลระบบ / หน้างาน"],
  H: ["ร้านค้าในงาน", "เจ้าของร้าน / พนักงาน"],
  E: ["ผู้ให้บริการอีเมล", "Gmail SMTP / Resend"],
  G: ["Slip2Go", "บริการตรวจสลิป"],
  M: ["Google Maps", "แผนที่สถานที่จัดงาน"],
};
const STORE = {
  D1: "ข้อมูลสมาชิก",
  D2: "อีเวนต์ โซนบัตร สินค้า",
  D3: "คำสั่งซื้อ / การจัดส่ง",
  D4: "การชำระเงิน / สลิป",
  D5: "บัตรและการเช็กอิน",
  D6: "โทเคนและร้านค้า",
  D7: "ประวัติการใช้งาน",
  D8: "คิวรอ / ลิงก์ชั่วคราว (Redis)",
};

// Each flow: [from, to, label] — from/to are a sub-process ("1.1"), an entity letter or a store id ("D1").
// A flow written with "<>" as its 4th item is read-and-write and gets a two-headed arrow.
const DIAGRAMS = [
  {
    file: "dfd-level0",
    heading: "Data Flow Diagram Level 0 — JoinTix",
    left: "กระบวนการหลัก",
    subs: [
      ["1.0", "สมัครสมาชิก", "และเข้าสู่ระบบ"],
      ["2.0", "อีเวนต์ สินค้า", "และการจัดส่ง"],
      ["3.0", "เลือกซื้อ", "และจองบัตร"],
      ["4.0", "ชำระเงิน", "และออกบัตร"],
      ["5.0", "เช็กอิน", "เข้างาน"],
      ["6.0", "โทเคน", "และร้านค้า"],
      ["7.0", "สมาชิก รายงาน", "และประวัติ"],
    ],
    flows: [
      ["C", "1.0", "ข้อมูลสมัคร / เข้าสู่ระบบ, รหัส OTP"],
      ["1.0", "C", "ผลเข้าสู่ระบบ / สถานะยืนยันอีเมล"],
      ["1.0", "E", "ลิงก์ / รหัสยืนยัน, ลิงก์ตั้งรหัสใหม่"],
      ["1.0", "D1", "บัญชีใหม่ / session / รหัสใหม่"],
      ["D1", "1.0", "บัญชี + รหัสผ่าน (hash)"],
      ["1.0", "D8", "นับครั้งที่ลอง"],
      ["D8", "1.0", "จำนวนครั้ง"],
      ["S", "2.0", "อีเวนต์ โซน สินค้า แบนเนอร์, เลขพัสดุ"],
      ["2.0", "S", "รายการอีเวนต์ / พัสดุรอส่ง"],
      ["2.0", "M", "ลิงก์สั้นของแผนที่"],
      ["M", "2.0", "ลิงก์ที่มีพิกัด"],
      ["2.0", "D2", "อีเวนต์ โซน สินค้า แบนเนอร์"],
      ["D2", "2.0", "ข้อมูลเดิม / ยอดขาย"],
      ["2.0", "D3", "เลขพัสดุ"],
      ["D3", "2.0", "พัสดุรอส่ง"],
      ["C", "3.0", "คำค้น โซน จำนวน สินค้า ผู้เข้างาน ที่อยู่"],
      ["3.0", "C", "ข้อมูลอีเวนต์ ลำดับคิว ยอดรวม"],
      ["D1", "3.0", "สถานะยืนยันอีเมล"],
      ["D2", "3.0", "โซน ราคา ที่เหลือ"],
      ["3.0", "D2", "เพิ่มยอดขาย / ตัดสต็อก"],
      ["3.0", "D3", "คำสั่งซื้อ ผู้เข้างาน ที่อยู่"],
      ["D3", "3.0", "คำสั่งซื้อที่หมดเวลา"],
      ["3.0", "D8", "เข้าคิว"],
      ["D8", "3.0", "ลำดับคิว"],
      ["C", "4.0", "รูปสลิป (คอม / มือถือ)"],
      ["4.0", "C", "QR พร้อมเพย์, ผลตรวจ, บัตร QR + โทเคน"],
      ["4.0", "S", "คิวสลิปรอตรวจ"],
      ["S", "4.0", "อนุมัติ / ปฏิเสธ"],
      ["4.0", "G", "QR บนสลิป"],
      ["G", "4.0", "ผลตรวจสลิป"],
      ["4.0", "E", "อีเมลบัตร QR"],
      ["D2", "4.0", "เลขพร้อมเพย์ของงาน"],
      ["D3", "4.0", "ยอดคำสั่งซื้อ"],
      ["4.0", "D3", "สถานะ + งานส่งอีเมล"],
      ["4.0", "D8", "ลิงก์แนบสลิปมือถือ"],
      ["D8", "4.0", "คำสั่งซื้อของลิงก์"],
      ["4.0", "D4", "สลิป + ผลตรวจ"],
      ["4.0", "D5", "บัตร + QR"],
      ["4.0", "D6", "โทเคนเริ่มต้นของบัตร"],
      ["S", "5.0", "QR บัตร, ให้เข้า / ยกเลิก, ส่งมอบสินค้า"],
      ["5.0", "S", "ผลสแกน ตัวนับ รายชื่อเข้างาน"],
      ["D2", "5.0", "อนุญาตกลับเข้าซ้ำ"],
      ["D3", "5.0", "สินค้าในคำสั่งซื้อ"],
      ["5.0", "D3", "เวลารับสินค้า"],
      ["D5", "5.0", "บัตร + ผู้เข้างาน"],
      ["5.0", "D5", "สถานะเช็กอิน + log"],
      ["S", "6.0", "เงินเติม / ปรับยอด, ร้าน เมนู พนักงาน"],
      ["6.0", "S", "ยอดโทเคนหลังเติม"],
      ["H", "6.0", "โทเคนต่อเมนู, QR บัตร + รายการขาย"],
      ["6.0", "H", "ผลตัดโทเคน, ยอดขายของร้าน"],
      ["D2", "6.0", "ราคาโทเคน"],
      ["D5", "6.0", "บัตรที่สแกน"],
      ["D6", "6.0", "ยอดคงเหลือ"],
      ["6.0", "D6", "เติม / ตัดโทเคน, ร้าน เมนู"],
      ["S", "7.0", "แก้ไขสมาชิก โรล, ตัวกรอง"],
      ["7.0", "S", "รายงาน CSV, ผู้ลงทะเบียน, audit log"],
      ["D1", "7.0", "สมาชิก / โรล"],
      ["7.0", "D1", "แก้สมาชิก / โรล"],
      ["D3", "7.0", "คำสั่งซื้อ"],
      ["D5", "7.0", "บัตร + การเข้างาน"],
      ["D6", "7.0", "โทเคน ยอดร้าน"],
      ["D7", "7.0", "audit log"],
    ],
  },
  {
    n: 1,
    title: "1.0 สมัครสมาชิกและเข้าสู่ระบบ",
    subs: [
      ["1.1", "สมัครสมาชิก"],
      ["1.2", "เข้าสู่ระบบ /", "ออกจากระบบ"],
      ["1.3", "ยืนยันอีเมล"],
      ["1.4", "ลืมรหัสผ่าน"],
    ],
    flows: [
      ["C", "1.1", "ชื่อ อีเมล เบอร์ รหัสผ่าน"],
      ["1.1", "C", "ผลการสมัคร"],
      ["1.1", "D1", "บัญชีใหม่ (รหัสผ่านแบบ hash)"],
      ["1.1", "D8", "เพิ่มตัวนับต่อ IP"],
      ["D8", "1.1", "จำนวนครั้งที่สมัคร"],
      ["C", "1.2", "อีเมล รหัสผ่าน จดจำฉัน"],
      ["1.2", "C", "session cookie"],
      ["D1", "1.2", "บัญชี + รหัสผ่าน (hash)"],
      ["1.2", "D1", "สร้าง / ลบ session"],
      ["1.2", "D8", "นับล็อกอินผิด"],
      ["D8", "1.2", "จำนวนครั้งที่ผิด"],
      ["C", "1.3", "ขอลิงก์ / รหัส OTP ที่กรอก"],
      ["1.3", "C", "สถานะยืนยันอีเมล"],
      ["1.3", "E", "ลิงก์ / รหัสยืนยัน"],
      ["1.3", "D1", "token / email_verified"],
      ["D1", "1.3", "token ที่ส่งไป"],
      ["C", "1.4", "อีเมล, รหัสผ่านใหม่"],
      ["1.4", "C", "ผลตั้งรหัสใหม่"],
      ["1.4", "E", "ลิงก์ตั้งรหัสผ่านใหม่"],
      ["D1", "1.4", "บัญชี / token"],
      ["1.4", "D1", "รหัสใหม่ / ลบทุก session"],
      ["1.4", "D8", "นับคำขอต่ออีเมล"],
      ["D8", "1.4", "จำนวนคำขอ"],
    ],
  },
  {
    n: 2,
    title: "2.0 อีเวนต์ สินค้า และการจัดส่ง",
    subs: [
      ["2.1", "จัดการอีเวนต์", "และโซนบัตร"],
      ["2.2", "จัดการสินค้า", "และตัวเลือก"],
      ["2.3", "จัดการแบนเนอร์", "หน้าแรก"],
      ["2.4", "จัดส่งสินค้า"],
    ],
    flows: [
      ["S", "2.1", "ข้อมูลงาน วันเวลา โซน ราคา โปสเตอร์ พร้อมเพย์"],
      ["2.1", "S", "ผลบันทึก / ยอดขายต่องาน"],
      ["2.1", "M", "ลิงก์สั้นของแผนที่"],
      ["M", "2.1", "ลิงก์ที่มีพิกัด"],
      ["2.1", "D2", "อีเวนต์ + โซนบัตร"],
      ["D2", "2.1", "ข้อมูลเดิม / ยอดขาย"],
      ["D3", "2.1", "มีคำสั่งซื้อแล้ว (ห้ามลบ)"],
      ["S", "2.2", "ชื่อ รูป ราคา ตัวเลือก สต็อก ค่าส่ง"],
      ["2.2", "S", "รายการสินค้า"],
      ["2.2", "D2", "สินค้า + ตัวเลือก"],
      ["D2", "2.2", "สินค้าเดิม / ยอดขาย"],
      ["S", "2.3", "ข้อความ ลิงก์ รูป ลำดับ แสดง/ซ่อน"],
      ["2.3", "S", "รายการแบนเนอร์"],
      ["2.3", "D2", "แบนเนอร์"],
      ["D2", "2.3", "แบนเนอร์เดิม"],
      ["S", "2.4", "ขนส่ง + เลขพัสดุ"],
      ["2.4", "S", "กล่องรอส่ง + ที่อยู่ / CSV"],
      ["D3", "2.4", "พัสดุที่จ่ายเงินแล้ว"],
      ["2.4", "D3", "เลขพัสดุ / เวลาส่ง"],
    ],
  },
  {
    n: 3,
    title: "3.0 เลือกซื้อและจองบัตร",
    subs: [
      ["3.1", "ค้นหาและ", "ดูอีเวนต์"],
      ["3.2", "เข้าคิวรอซื้อ"],
      ["3.3", "ล็อกบัตร", "สร้างคำสั่งซื้อ"],
      ["3.4", "กรอกข้อมูล", "ผู้เข้างาน"],
      ["3.5", "ยกเลิก / คืนบัตร", "ที่หมดเวลา"],
    ],
    flows: [
      ["C", "3.1", "คำค้น / ตัวกรอง"],
      ["3.1", "C", "อีเวนต์ โซน ราคา สินค้า"],
      ["D2", "3.1", "อีเวนต์ที่เผยแพร่"],
      ["C", "3.2", "กดซื้อบัตร"],
      ["3.2", "C", "ลำดับคิว"],
      ["3.2", "D8", "เข้าคิว / ถามซ้ำ"],
      ["D8", "3.2", "ลำดับคิว / ได้ช่อง"],
      ["3.2", "3.3", "ได้ช่องซื้อ"],
      ["C", "3.3", "โซน จำนวน สินค้า วิธีรับ ที่อยู่"],
      ["3.3", "C", "เลขคำสั่งซื้อ + เวลาที่เหลือ"],
      ["D1", "3.3", "สถานะยืนยันอีเมล"],
      ["D2", "3.3", "ที่เหลือ / สต็อก"],
      ["3.3", "D2", "เพิ่มยอดขาย / ตัดสต็อก"],
      ["3.3", "D3", "คำสั่งซื้อ (ล็อก 15 นาที)"],
      ["3.3", "3.4", "คำสั่งซื้อที่ล็อกแล้ว"],
      ["C", "3.4", "ชื่อ นามสกุล อีเมล ทุกใบ"],
      ["3.4", "D3", "ผู้เข้างาน"],
      ["C", "3.5", "กดยกเลิก"],
      ["3.5", "C", "ผลยกเลิก"],
      ["D3", "3.5", "คำสั่งซื้อที่หมดเวลา"],
      ["3.5", "D3", "สถานะ ยกเลิก / หมดเวลา"],
      ["3.5", "D2", "คืนยอดขาย + สต็อก"],
    ],
  },
  {
    n: 4,
    title: "4.0 ชำระเงินและออกบัตร",
    subs: [
      ["4.1", "แสดง QR", "พร้อมเพย์"],
      ["4.2", "รับสลิป", "(คอม / มือถือ)"],
      ["4.3", "ตรวจสลิป", "อัตโนมัติ"],
      ["4.4", "ทีมงาน", "ตรวจสลิป"],
      ["4.5", "ออกบัตร", "และโทเคน"],
      ["4.6", "ส่งอีเมลบัตร"],
    ],
    flows: [
      ["D3", "4.1", "ยอดคำสั่งซื้อ"],
      ["D2", "4.1", "เลขพร้อมเพย์ของงาน"],
      ["4.1", "C", "QR พร้อมเพย์ + ยอด"],
      ["C", "4.2", "รูปสลิป + QR บนสลิป"],
      ["4.2", "C", "QR ลิงก์มือถือ / ผลส่งสลิป"],
      ["4.2", "D8", "ลิงก์มือถือ (10 นาที)"],
      ["D8", "4.2", "คำสั่งซื้อของลิงก์"],
      ["4.2", "D4", "รูปสลิป + hash ของ QR"],
      ["4.2", "4.3", "สลิปใหม่"],
      ["4.3", "G", "QR บนสลิป"],
      ["G", "4.3", "ยอด บัญชีผู้รับ เลขอ้างอิง"],
      ["4.3", "D4", "ผลตรวจ"],
      ["4.3", "4.4", "ตรวจไม่ได้ / ยอดไม่พอ"],
      ["4.3", "4.5", "สลิปผ่าน"],
      ["D4", "4.4", "คิวสลิปรอตรวจ"],
      ["4.4", "S", "รูปสลิป + ยอด + ผลธนาคาร"],
      ["S", "4.4", "อนุมัติ / ปฏิเสธ + เหตุผล"],
      ["4.4", "D3", "ให้แนบใหม่ / ยกเลิก"],
      ["4.4", "4.5", "สลิปที่อนุมัติ"],
      ["4.5", "D3", "จ่ายแล้ว + งานส่งอีเมล (outbox)"],
      ["4.5", "D5", "บัตร + QR"],
      ["4.5", "D6", "โทเคนเริ่มต้นของแต่ละบัตร"],
      ["4.5", "C", "บัตร QR + โทเคน"],
      ["4.5", "4.6", "คำสั่งซื้อที่จ่ายแล้ว"],
      ["D5", "4.6", "บัตรของผู้เข้างาน"],
      ["4.6", "E", "อีเมลบัตรถึงผู้ซื้อและผู้เข้างาน"],
    ],
  },
  {
    n: 5,
    title: "5.0 เช็กอินเข้างาน",
    subs: [
      ["5.1", "สแกน /", "ค้นหาบัตร"],
      ["5.2", "ให้เข้างาน"],
      ["5.3", "ยกเลิกเช็กอิน"],
      ["5.4", "ส่งมอบสินค้า"],
      ["5.5", "รายชื่อ", "เข้างาน"],
    ],
    flows: [
      ["S", "5.1", "QR / รหัสบัตร + งานของประตู"],
      ["5.1", "S", "ผลสแกน (ถูก / ใช้แล้ว / ผิดงาน)"],
      ["D5", "5.1", "บัตร + ผู้เข้างาน"],
      ["D3", "5.1", "คำสั่งซื้อ + สินค้า"],
      ["5.1", "D5", "บันทึกการสแกน"],
      ["5.1", "5.2", "บัตรที่ถูกต้อง"],
      ["S", "5.2", "กดให้เข้างาน (kiosk ให้เข้าเอง)"],
      ["5.2", "S", "ผลให้เข้า"],
      ["D2", "5.2", "อนุญาตกลับเข้าซ้ำ"],
      ["5.2", "D5", "สถานะใช้แล้ว + เวลา"],
      ["S", "5.3", "ยกเลิกเช็กอิน"],
      ["5.3", "D5", "คืนสถานะบัตร"],
      ["S", "5.4", "ส่งมอบสินค้าแล้ว"],
      ["5.4", "D3", "เวลารับสินค้า"],
      ["S", "5.5", "ตัวกรอง / คำค้น"],
      ["5.5", "S", "รายชื่อ + ตัวนับ + CSV"],
      ["D5", "5.5", "บัตร + การเช็กอิน"],
    ],
  },
  {
    n: 6,
    title: "6.0 โทเคนและร้านค้า",
    subs: [
      ["6.1", "เติมโทเคน"],
      ["6.2", "ปรับยอด", "โทเคน"],
      ["6.3", "จัดการร้าน", "และเมนู"],
      ["6.4", "ขายที่ร้าน /", "ตัดโทเคน"],
      ["6.5", "ยกเลิก", "รายการ"],
    ],
    flows: [
      ["S", "6.1", "QR บัตร + เงินที่โอน + สลิป"],
      ["6.1", "S", "โทเคนที่ได้ + เงินทอน"],
      ["D2", "6.1", "ราคาโทเคนของงาน"],
      ["D5", "6.1", "บัตรที่สแกน"],
      ["6.1", "D6", "รายการเติม"],
      ["S", "6.2", "จำนวน + เหตุผล"],
      ["6.2", "S", "ยอดหลังปรับ (ติดลบได้)"],
      ["6.2", "D6", "รายการปรับยอด"],
      ["S", "6.3", "ร้าน เมนู พนักงาน เจ้าของ"],
      ["H", "6.3", "โทเคนต่อเมนู"],
      ["6.3", "H", "เมนู + ยอดที่จะได้รับ"],
      ["6.3", "D6", "ร้าน เมนู พนักงาน"],
      ["D6", "6.3", "ร้านเดิม + ยอดขาย"],
      ["H", "6.4", "QR บัตร + เมนูที่ขาย"],
      ["6.4", "H", "ผลตัดโทเคน / ยอดคงเหลือ"],
      ["D5", "6.4", "บัตรที่สแกน"],
      ["D6", "6.4", "ยอดโทเคนคงเหลือ"],
      ["6.4", "D6", "รายการขาย / ตัดโทเคน"],
      ["H", "6.5", "ยกเลิกรายการขาย"],
      ["6.5", "H", "ผลยกเลิก"],
      ["6.5", "D6", "คืนโทเคน"],
    ],
  },
  {
    n: 7,
    title: "7.0 สมาชิก รายงาน และประวัติ",
    subs: [
      ["7.1", "จัดการสมาชิก"],
      ["7.2", "จัดการโรล", "และสิทธิ์"],
      ["7.3", "รายงาน", "ต่องาน"],
      ["7.4", "ผู้ลงทะเบียน"],
      ["7.5", "ประวัติ", "การใช้งาน"],
    ],
    flows: [
      ["S", "7.1", "แก้ข้อมูล / ตั้งรหัส / ลบ / ออกจากระบบ"],
      ["7.1", "S", "ข้อมูลสมาชิก + อุปกรณ์"],
      ["D1", "7.1", "บัญชี + session"],
      ["7.1", "D1", "ข้อมูลที่แก้ / ลบ session"],
      ["D3", "7.1", "คำสั่งซื้อของสมาชิก"],
      ["D6", "7.1", "โทเคนของสมาชิก"],
      ["S", "7.2", "ชื่อโรล + สิทธิ์ที่ติ๊ก"],
      ["7.2", "S", "รายการโรล"],
      ["D1", "7.2", "โรลที่มี"],
      ["7.2", "D1", "โรล / โรลของสมาชิก"],
      ["S", "7.3", "งานที่เลือก"],
      ["7.3", "S", "รายงาน + CSV"],
      ["D3", "7.3", "รายรับ บัตร สินค้า"],
      ["D6", "7.3", "เงินเติม ค่าใช้จ่ายร้าน"],
      ["S", "7.4", "ตัวกรอง / คำค้น"],
      ["7.4", "S", "รายชื่อ + CSV"],
      ["D1", "7.4", "ทุกบัญชีที่สมัคร"],
      ["D5", "7.4", "บัตร + การเข้างาน"],
      ["S", "7.5", "ตัวกรอง / ช่วงเวลา"],
      ["7.5", "S", "ประวัติ + CSV"],
      ["D7", "7.5", "audit log"],
    ],
  },
];

const W = 1560, CX = 800, R = 74;
const LX = 60, LW = 250, LH = 74, LGAP = 18; // entity boxes on the left
const SX = 1250, SW = 270, SH = 46, SGAP = 14; // data stores on the right
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const kind = (id) => (/^\d/.test(id) ? "sub" : id.startsWith("D") ? "store" : "ent");

function build(d) {
  const out = [];
  const subIds = d.subs.map((s) => s[0]);
  // What each row draws on its sides, in first-seen order
  const rows = subIds.map((id) => {
    const left = [], right = [];
    for (const [a, b] of d.flows) {
      const other = a === id ? b : b === id ? a : null;
      if (!other || kind(other) === "sub") continue;
      const side = kind(other) === "ent" ? left : right;
      if (!side.includes(other)) side.push(other);
    }
    return { id, left, right };
  });
  const seen = (side, x) => rows.filter((r) => r[side].includes(x)).length > 1;
  // Row heights from what they hold
  let y = 150;
  for (const r of rows) {
    r.h = Math.max(230, r.left.length * (LH + LGAP) + 50, r.right.length * (SH + SGAP) + 50);
    r.cy = y + r.h / 2;
    y += r.h;
  }
  const H = y + 70;
  const rowOf = Object.fromEntries(rows.map((r) => [r.id, r]));

  const lines = [], labels = [], shapes = [];
  const line = (a, b, both) =>
    lines.push(`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" class="flow"${both ? ' marker-start="url(#arrow)"' : ""}/>`);
  const label = (x, y, text, anchor = "middle") => labels.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" class="label">${esc(text)}</text>`);

  for (const r of rows) {
    // Boxes for this row
    const place = (n, i, h, gap) => r.cy - (n * (h + gap) - gap) / 2 + i * (h + gap);
    const boxes = {};
    r.left.forEach((e, i) => {
      const by = place(r.left.length, i, LH, LGAP);
      boxes[e] = { edge: LX + LW, cy: by + LH / 2 };
      shapes.push(`<rect x="${LX}" y="${by}" width="${LW}" height="${LH}" rx="6" class="entity"/>`);
      if (seen("left", e)) shapes.push(`<line x1="${LX}" y1="${by + 16}" x2="${LX + 16}" y2="${by}" stroke="#111" stroke-width="2"/>`);
      shapes.push(`<text x="${LX + LW / 2}" y="${by + 33}" text-anchor="middle" class="ename">${esc(ENT[e][0])}</text>`);
      shapes.push(`<text x="${LX + LW / 2}" y="${by + 54}" text-anchor="middle" class="esub">${esc(ENT[e][1])}</text>`);
    });
    r.right.forEach((s, i) => {
      const by = place(r.right.length, i, SH, SGAP);
      boxes[s] = { edge: SX, cy: by + SH / 2 };
      shapes.push(`<rect x="${SX}" y="${by}" width="${SW}" height="${SH}" fill="#fff"/>`);
      shapes.push(`<path d="M${SX + SW},${by} H${SX} V${by + SH} H${SX + SW}" fill="none" stroke="#111" stroke-width="2"/>`);
      shapes.push(`<line x1="${SX + 50}" y1="${by}" x2="${SX + 50}" y2="${by + SH}" stroke="#111" stroke-width="2"/>`);
      if (seen("right", s)) shapes.push(`<line x1="${SX + 8}" y1="${by}" x2="${SX + 8}" y2="${by + SH}" stroke="#111" stroke-width="2"/>`);
      shapes.push(`<text x="${SX + 29}" y="${by + 29}" text-anchor="middle" class="sid">${s}</text>`);
      shapes.push(`<text x="${SX + 62}" y="${by + 29}" class="sname">${esc(STORE[s])}</text>`);
    });

    // Flows between this row's sub-process and its boxes, grouped per box
    for (const side of [r.left, r.right]) {
      // Every flow on this side leaves the circle at its own height, so lines to stacked boxes don't meet in one point
      const all = side.flatMap((other) => d.flows.filter(([a, b]) => (a === r.id && b === other) || (b === r.id && a === other)).map((f) => [other, f]));
      const step = Math.min(26, (R * 1.5) / Math.max(1, all.length - 1));
      for (const other of side) {
      const group = d.flows.filter(([a, b]) => (a === r.id && b === other) || (b === r.id && a === other));
      const box = boxes[other];
      const leftSide = box.edge < CX;
      group.forEach(([a, , text, mode], i) => {
        const off = (i - (group.length - 1) / 2) * 26;
        const k = all.findIndex(([, f]) => f === group[i]);
        const soff = (k - (all.length - 1) / 2) * step;
        const T = [box.edge + (leftSide ? 1 : -1), box.cy + off];
        // Start on the circle where a level line at that height leaves it
        const s = Math.sqrt(Math.max(0, R * R - soff * soff));
        const S = [CX + (leftSide ? -s : s), r.cy + soff];
        const toSub = a === other;
        if (mode === "<>") line(S, T, true);
        else if (toSub) line(T, S);
        else line(S, T);
        // Label above its line, or below for the lower of a pair
        const below = all.length > 1 && k === all.length - 1; // only the lowest line on this side has room under it
        const mx = (S[0] + T[0]) / 2, my = (S[1] + T[1]) / 2;
        label(mx, below ? my + 18 : my - 7, text);
      });
      }
    }
  }

  // Flows between sub-processes: straight down the column for neighbours, a bow on the left for the rest
  for (const [a, b, text] of d.flows) {
    if (kind(a) !== "sub" || kind(b) !== "sub") continue;
    const ra = rowOf[a], rb = rowOf[b];
    const ia = subIds.indexOf(a), ib = subIds.indexOf(b);
    if (Math.abs(ia - ib) === 1) {
      const x = CX + (ia < ib ? 0 : 14);
      const y1 = ra.cy + (ia < ib ? R : -R), y2 = rb.cy + (ia < ib ? -R : R);
      line([x, y1], [x, y2 + (ia < ib ? -2 : 2)]);
      label(x + 12, (y1 + y2) / 2 + 5, text, "start");
    } else {
      const sa = [CX + R * 0.6, ra.cy + R * 0.8], sb = [CX + R * 0.6, rb.cy - R * 0.8];
      const bend = CX + 230;
      lines.push(`<path d="M${sa[0]},${sa[1]} C${bend},${sa[1] + 60} ${bend},${sb[1] - 60} ${sb[0] + 2},${sb[1] - 2}" class="flow"/>`);
      label(bend - 30, sa[1] + 70, text, "start");
    }
  }

  // Sub-process circles
  const circles = d.subs.map(([id, ...name]) => {
    const r = rowOf[id];
    const top = name.length === 1 ? r.cy + 12 : r.cy + 2;
    return (
      `<circle cx="${CX}" cy="${r.cy}" r="${R}" fill="#111"/>` +
      `<text x="${CX}" y="${r.cy - 24}" text-anchor="middle" font-size="16" font-weight="700" fill="#bbb">${id}</text>` +
      name.map((l, i) => `<text x="${CX}" y="${top + i * 21}" text-anchor="middle" font-size="16" font-weight="700" fill="#fff">${esc(l)}</text>`).join("")
    );
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Noto Sans Thai','Sarabun','Leelawadee UI',Tahoma,sans-serif">
  <!-- JoinTix ${d.heading ?? `DFD Level 1 of process ${d.n}.0`}. Generated by scripts/dfd.js (edit there, not here). -->
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#111"/></marker>
    <style>
      .flow { stroke: #111; stroke-width: 1.6; fill: none; marker-end: url(#arrow); }
      .entity { fill: #f4f4f5; stroke: #111; stroke-width: 2; }
      .ename { font-size: 17px; font-weight: 700; fill: #111; }
      .esub { font-size: 12.5px; fill: #555; }
      .label { font-size: 13.5px; fill: #222; paint-order: stroke; stroke: #fff; stroke-width: 4px; stroke-linejoin: round; }
      .sid { font-size: 14px; font-weight: 700; fill: #111; }
      .sname { font-size: 14px; fill: #111; }
      .title { font-size: 26px; font-weight: 700; fill: #111; }
      .note { font-size: 13px; fill: #666; }
    </style>
  </defs>
  <rect width="${W}" height="${H}" fill="#fff"/>
  <text x="40" y="52" class="title">${esc(d.heading ?? `DFD Level 1 — ${d.title}`)}</text>
  <text x="40" y="78" class="note">ซ้าย = บุคคล/ระบบภายนอก (ขีดมุม = วาดซ้ำ) · กลาง = ${d.left ?? "กระบวนการย่อย"} · ขวา = ที่เก็บข้อมูล (มีขีดคู่ = วาดซ้ำ)</text>
  ${lines.join("\n  ")}
  ${shapes.join("\n  ")}
  ${circles.join("\n  ")}
  ${labels.join("\n  ")}
  <text x="40" y="${H - 28}" class="note">ทุกกระบวนการที่เปลี่ยนข้อมูลบันทึกลง D7 ประวัติการใช้งานด้วย (ไม่วาดเส้นเพื่อให้อ่านง่าย)</text>
</svg>
`;
  return { svg, W, H };
}

const dir = process.argv[2] ?? "docs";
const sizes = {};
for (const d of DIAGRAMS) {
  const { svg, W: w, H: h } = build(d);
  const file = path.join(dir, `${d.file ?? `dfd-level1-${d.n}`}.svg`);
  fs.writeFileSync(file, svg);
  sizes[file] = [w, h];
}
console.log(JSON.stringify(sizes));
