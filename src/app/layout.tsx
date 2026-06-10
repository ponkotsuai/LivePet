import type { Metadata } from "next";
import "@/app/globals.css";

export const metadata: Metadata = {
  title: "LivePet",
  description: "Twitch配信者向けの視聴者育成ペットシステム"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
