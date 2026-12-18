import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
 title: "EUTONOS RECURSE",
 description: "Guide ChatGPT and Codex through staged reviews; track progress, check references and manage private project files.",
 icons: { icon: "/eutonos-logo-medium.png" },
 robots: { index: false, follow: false }
};
export default function Layout({children}:{children:React.ReactNode}){
 return <html lang="en"><body>{children}</body></html>
}
