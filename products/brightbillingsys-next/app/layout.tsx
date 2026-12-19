import type { Metadata } from 'next';
import { ClerkProvider } from '@clerk/nextjs';
import Link from 'next/link';
import './globals.css';
export const metadata:Metadata={title:'BrightBillingSys',description:'Retail billing and inventory workspace',robots:{index:false,follow:false}};
export default function RootLayout({children}:{children:React.ReactNode}){return <ClerkProvider><html lang="en"><body><header><Link href="/">BrightBillingSys</Link><nav><Link href="/#features">Features</Link><Link href="/#pricing">Pricing</Link><Link href="/sign-in">Login</Link></nav></header>{children}<footer>© 2026 BGOC Workspace. All rights reserved.</footer></body></html></ClerkProvider>}