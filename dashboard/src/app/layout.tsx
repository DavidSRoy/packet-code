import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next, Barlow_Condensed, Libre_Franklin } from "next/font/google";
import { AppNav } from "@/components/shell/AppNav";
import "./globals.css";

const libreFranklin = Libre_Franklin({
	subsets: ["latin"],
	weight: ["400", "600"],
	variable: "--font-libre-franklin",
	display: "swap",
});

const atkinson = Atkinson_Hyperlegible_Next({
	subsets: ["latin"],
	weight: ["400", "700"],
	variable: "--font-atkinson",
	display: "swap",
});

const barlow = Barlow_Condensed({
	subsets: ["latin"],
	weight: ["600"],
	variable: "--font-barlow",
	display: "swap",
});

export const metadata: Metadata = {
	title: "Packet operations",
	robots: { index: false, follow: false },
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		<html lang="en" className={`${libreFranklin.variable} ${atkinson.variable} ${barlow.variable}`}>
			<body className="antialiased">
				<AppNav />
				<main className="app-main pad">{children}</main>
			</body>
		</html>
	);
}
