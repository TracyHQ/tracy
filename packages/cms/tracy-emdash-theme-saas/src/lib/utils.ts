import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** shadcn's class merger: conditional classes, last Tailwind utility wins. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * A heading as HTML in which a short hyphenated word ("usage-based", up to 16 characters) never breaks at its hyphen: each
 * such compound is one no-wrap span; a longer one ("mean-time-to-resolution") may break at a hyphen, or it would not fit a line. The text is escaped; use with `set:html`.
 */
export function keepCompounds(text: string): string {
  const esc = String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
  return esc.replace(/([\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+)/gu, (m) =>
    m.length <= 16 ? `<span style="white-space:nowrap">${m}</span>` : m
  )
}
