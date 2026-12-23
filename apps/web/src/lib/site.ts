export const site = {
  url: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3100',
  whatsapp: process.env.NEXT_PUBLIC_WHATSAPP || '',
  phone: process.env.NEXT_PUBLIC_PHONE || '',
  bkash: process.env.NEXT_PUBLIC_BKASH || '',
  /** Turn on only after a real SMS gateway works, so the page never promises what is not there. */
  smsLive: process.env.NEXT_PUBLIC_SMS_LIVE === 'true',
};
