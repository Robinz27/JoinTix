import type { Metadata } from "next";
import { THEME_SCRIPT } from "@/lib/theme";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "JoinTix", template: "%s - JoinTix" },
  description: "ระบบขายบัตรอีเวนต์ครบวงจร ซื้อบัตรพร้อมสินค้า จ่ายด้วยพร้อมเพย์ รับ QR เข้างานทางอีเมล ใช้โทเคนแทนเงินสดภายในงาน",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="th"
      // Light until THEME_SCRIPT says otherwise; ThemeToggle flips the class without re-rendering this layout
      className={`${fontVariables} h-full antialiased motion-safe:scroll-smooth`}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        {/* text/plain on the client keeps React from warning about a <script> it won't run (guides/preventing-flash-before-hydration) */}
        <script
          type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }}
        />
      </head>
      {/* The storefront's navbar and footer live in (site)/layout.tsx; หลังบ้าน (admin/) has its own frame */}
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
