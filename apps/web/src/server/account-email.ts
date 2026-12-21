import { site } from '../seo'

export const codeLifetimeMinutes = 10

export function accountEmail(otp: string, reset: boolean) {
  if (!/^\d{6}$/.test(otp)) throw Error('Expected a six-digit account code')
  const heading = reset ? 'Reset your password' : 'Verify your email'
  const instruction = reset ? 'Enter this code to choose a new password.' : 'Enter this code to finish signing up.'
  const expires = `Expires in ${codeLifetimeMinutes} minutes`
  const note = 'If you didn’t request this code, you can ignore this email.'
  // Adjacent spans keep the digits in order without adding whitespace on copy.
  const digits = [...otp].map(digit =>
    `<span style="display:inline-block;vertical-align:middle;width:14%;max-width:43px;margin:0 1%;border-radius:10px;background-color:#e4efff;color:#0a1433;font:700 28px/52px Arial,sans-serif">${digit}</span>`
  ).join('')
  return {
    subject: heading + ' | Personality Academy',
    text: `${heading}\n\n${instruction}\n\n${otp}\n\n${expires}.\n\n${note}`,
    html: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${heading}</title></head>
<body style="margin:0;padding:0">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-family:Arial,Helvetica,sans-serif">
<tr><td align="center" style="padding:20px 8px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;text-align:center">
<tr><td bgcolor="#0a1433" style="border-radius:24px;padding:32px 16px 36px;background-image:radial-gradient(ellipse 85% 65% at 50% -12%,#365fae,#0a1433)">
<img src="${site}/logo.png" width="60" height="60" alt="" style="display:block;margin:0 auto;border:0">
<div style="margin:12px 0 0;font-size:27px;line-height:32px;font-weight:700;color:#f4f8ff;letter-spacing:-1px">Personality Academy</div>
<h1 style="margin:30px 0 6px;color:#f4f8ff;font-size:19px;line-height:26px;letter-spacing:-0.4px">${heading}</h1>
<p style="margin:0;color:#bdcce4;font-size:15px;line-height:22px">${instruction}</p>
<div dir="ltr" style="margin:22px auto 16px;max-width:320px;white-space:nowrap;text-align:center">${digits}</div>
<p style="margin:0;color:#bdcce4;font-size:14px;line-height:20px">${expires}</p>
</td></tr>
<tr><td style="padding:18px 14px 0;color:#768399;font-size:13px;line-height:20px">${note}</td></tr>
</table></td></tr></table></body></html>`,
  }
}
