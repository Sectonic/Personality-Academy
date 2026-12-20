export const codeLifetimeMinutes = 10

export function accountEmail(otp: string, reset: boolean) {
  if (!/^\d{6}$/.test(otp)) throw Error('Expected a six-digit account code')
  const heading = reset ? 'Reset your password' : 'Verify your email'
  const instruction = reset ? 'Enter this code to choose a new password.' : 'Enter this code to finish signing up.'
  const expires = `Expires in ${codeLifetimeMinutes} minutes`
  const note = 'If you didn’t request this code, you can ignore this email.'
  // Keep the code in a single text node for selection and OS autofill. The solid
  // background and table layout also work in clients without gradient support.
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
<div style="font-size:15px;line-height:22px;font-weight:700;color:#bedbff;letter-spacing:-0.35px">Personality Academy</div>
<h1 style="margin:28px 0 8px;color:#f4f8ff;font-size:26px;line-height:32px;letter-spacing:-0.8px">${heading}</h1>
<p style="margin:0;color:#bdcce4;font-size:15px;line-height:22px">${instruction}</p>
<p dir="ltr" style="margin:24px auto 14px;max-width:272px;border-radius:16px;background-color:#e4efff;color:#0a1433;font:700 36px/44px 'Courier New',monospace;letter-spacing:6px;padding:14px 0 14px 6px">${otp}</p>
<p style="margin:0;color:#bdcce4;font-size:14px;line-height:20px">${expires}</p>
</td></tr>
<tr><td style="padding:18px 14px 0;color:#768399;font-size:13px;line-height:20px">${note}</td></tr>
</table></td></tr></table></body></html>`,
  }
}
