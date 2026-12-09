import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TypeRush — Type Fast. Run Faster.",
  description:
    "Test your typing speed, build your accuracy, and race your way to victory in TypeRush.",
  keywords: ["typing test", "typing game", "WPM", "racing game"],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
