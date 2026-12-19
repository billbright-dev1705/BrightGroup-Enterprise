import type { ButtonHTMLAttributes } from 'react';
export function Button({className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>){return <button className={'inline-flex min-h-11 items-center justify-center rounded-lg bg-[#a8f000] px-4 py-2 font-semibold text-[#14220b] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 '+className} {...props}/>;}
