import localFont from 'next/font/local'

export const google = localFont({
  src: './google-sans.ttf',
  weight: '400 600',
  variable: '--font-google',
  display: 'swap',
})

export const code = localFont({
  src: './ibm-plex-mono.ttf',
  weight: '400',
  variable: '--font-code',
  display: 'swap',
})

export const title = localFont({
  src: './science-gothic.ttf',
  weight: '100 900',
  variable: '--font-title',
  display: 'swap',
})

export const brand = localFont({
  src: './great-vibes.ttf',
  weight: '400',
  variable: '--font-brand',
  display: 'swap',
})
