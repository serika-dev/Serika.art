/**
 * Serika's email layout, ported from SerikaStreaming (src/lib/server/email-layout.ts)
 * so Serika.art mail looks like every other Serika email.
 *
 * Built from tables and inline styles so it holds together in Gmail and Outlook. Headings
 * use Outfit; mail apps that don't load web fonts fall back to Arial Black. No boxed or
 * pill-shaped containers: details read as running lines of text.
 */

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const SITE_URL = 'https://serika.art';
export const DISCORD_INVITE_URL = 'https://discord.gg/5s2zgwn35y';

const COLORS = {
  page: '#07040d',
  text: '#e9e1fb',
  muted: '#8b7fa3',
  accent: '#c084fc',
  accentStrong: '#a855f7',
  button: '#7c3aed',
  hairline: 'rgba(192,132,252,0.18)',
};

const BODY_FONT = "Outfit, 'Segoe UI', Aptos, Calibri, Arial, Helvetica, sans-serif";
const DISPLAY_FONT = "Outfit, 'Arial Black', 'Segoe UI Black', Arial, Helvetica, sans-serif";
const BANNER_URL = 'https://pbs.twimg.com/profile_banners/2035306328575668225/1774090527/600x200';

/** A heading for a section inside an email body: Outfit black italic, uppercase. */
export function emailHeading(text: string): string {
  return `<h2 style="margin:32px 0 10px 0; font-family:${DISPLAY_FONT}; font-size:19px; line-height:24px; font-weight:900; font-style:italic; text-transform:uppercase; letter-spacing:0.2px; color:#ffffff;">${escapeHtml(text)}</h2>`;
}

/** A paragraph of body text. `html` is trusted markup; escape user data before passing it. */
export function emailParagraph(html: string, options: { last?: boolean } = {}): string {
  return `<p style="margin:0 0 ${options.last ? 0 : 16}px 0; font-family:${BODY_FONT}; font-size:16px; line-height:26px; color:${COLORS.text};">${html}</p>`;
}

/** An inline link in the brand colour. */
export function emailLink(url: string, text: string): string {
  return `<a href="${escapeHtml(url)}" style="color:${COLORS.accent}; font-weight:700; text-decoration:underline;">${escapeHtml(text)}</a>`;
}

/** Brand-coloured emphasis for a word or two. `html` is trusted. */
export function emailAccent(html: string): string {
  return `<span style="color:${COLORS.accent}; font-weight:700;">${html}</span>`;
}

/**
 * Label and value lines as running text (the same look as the details block),
 * for use inside the body. Labels are escaped; values are trusted HTML.
 */
export function emailLines(lines: Array<{ label: string; html: string }>): string {
  const rows = lines
    .map(
      (l, i) =>
        `<p style="margin:0 0 ${i === lines.length - 1 ? 0 : 8}px 0; font-family:${BODY_FONT}; font-size:15px; line-height:23px; color:${COLORS.text};"><span style="color:${COLORS.accent}; font-weight:700;">${escapeHtml(l.label)}</span>&nbsp;&nbsp;${l.html}</p>`
    )
    .join('');
  return `<div style="margin:4px 0 16px 0;">${rows}</div>`;
}

/** Inline code, e.g. an endpoint path. Escaped. */
export function emailCode(text: string): string {
  return `<span style="font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size:14px; color:#ffffff;">${escapeHtml(text)}</span>`;
}

/** A row of large figures with a caption under each, e.g. before/after numbers. No boxes. */
export function emailFigures(figures: Array<{ value: string; caption: string }>): string {
  const width = Math.floor(100 / figures.length);
  const cells = figures
    .map(
      (f) => `<td valign="top" width="${width}%" style="padding:0 12px 0 0;">
        <div style="font-family:${DISPLAY_FONT}; font-size:32px; line-height:36px; font-weight:900; font-style:italic; color:#ffffff;">${escapeHtml(f.value)}</div>
        <div style="margin:6px 0 0 0; font-family:${BODY_FONT}; font-size:13px; line-height:19px; color:${COLORS.muted};">${escapeHtml(f.caption)}</div>
      </td>`
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px 0;"><tr>${cells}</tr></table>`;
}

export interface BrandEmail {
  /** Small uppercase line above the title, e.g. "Serika.art API". */
  eyebrow: string;
  title: string;
  /** Inbox preview text, hidden in the email itself. */
  preheader?: string;
  /** Trusted HTML shown after the greeting. Escape user data before passing it. */
  introHtml: string;
  /** Label and value lines, shown as running text. Both are escaped. */
  details?: Array<{ label: string; value: string }>;
  /** Trusted HTML after the details: extra paragraphs, sections, figures. */
  bodyHtml?: string;
  cta?: { url: string; label: string };
  /** Trusted HTML for the line before the sign-off. */
  closingHtml?: string;
  /** Why the reader got this email, shown small in the footer. Escaped. */
  reason?: string;
}

export function renderBrandEmail(email: BrandEmail): string {
  const title = escapeHtml(email.title);

  const preheader = email.preheader
    ? `<div style="display:none; max-height:0; overflow:hidden; mso-hide:all; font-size:1px; line-height:1px; color:${COLORS.page}; opacity:0;">${escapeHtml(email.preheader)}${'&nbsp;&zwnj;'.repeat(60)}</div>`
    : '';

  const details = (email.details ?? [])
    .map(
      (d, i, all) =>
        `<p style="margin:0 0 ${i === all.length - 1 ? 0 : 6}px 0; font-family:${BODY_FONT}; font-size:16px; line-height:24px; color:${COLORS.text};"><span style="color:${COLORS.accent}; font-weight:700;">${escapeHtml(d.label)}</span>&nbsp;&nbsp;${escapeHtml(d.value)}</p>`
    )
    .join('');
  const detailsBlock = details ? `<div style="margin:20px 0 4px 0;">${details}</div>` : '';

  const cta = email.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:30px 0 6px 0;"><tr>
            <td bgcolor="${COLORS.button}" style="background-color:${COLORS.button}; background-image:linear-gradient(90deg, #5b21b6 0%, #7c3aed 100%); border-radius:2px;">
              <a href="${escapeHtml(email.cta.url)}" style="display:inline-block; padding:15px 30px; font-family:${DISPLAY_FONT}; font-size:15px; line-height:18px; font-weight:900; font-style:italic; letter-spacing:1px; text-transform:uppercase; color:#ffffff; text-decoration:none;">${escapeHtml(email.cta.label)}</a>
            </td>
          </tr></table>`
    : '';

  const closing = email.closingHtml ?? 'Thank you for being part of Serika.';

  const footerLinks = [
    `<a href="${SITE_URL}" style="color:#a78bfa; text-decoration:none;">serika.art</a>`,
    `<a href="${DISCORD_INVITE_URL}" style="color:#a78bfa; text-decoration:none;">Discord</a>`,
  ].join(`<span style="color:${COLORS.muted};">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<link href="https://fonts.googleapis.com/css2?family=Outfit:ital,wght@0,400;0,700;0,900;1,900&display=swap" rel="stylesheet">
<title>${title}</title>
</head>
<body style="margin:0; padding:0; background-color:${COLORS.page};">
${preheader}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.page}" style="background-color:${COLORS.page};">
  <tr>
    <td align="center" style="padding:0;">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px;">
        <tr>
          <td style="line-height:0; font-size:0;">
            <img src="${BANNER_URL}" alt="Serika" width="600" style="display:block; width:100%; max-width:600px; height:auto; border:0;">
          </td>
        </tr>
        <tr>
          <td height="3" bgcolor="${COLORS.accentStrong}" style="height:3px; line-height:3px; font-size:0; background-color:${COLORS.accentStrong}; background-image:linear-gradient(90deg, #5b21b6 0%, #a855f7 50%, #7c3aed 100%);">&nbsp;</td>
        </tr>
        <tr>
          <td style="padding:40px 36px 8px 36px; background-color:#09050f; background-image:radial-gradient(circle at top right, rgba(168,85,247,0.16) 0%, rgba(168,85,247,0) 40%), linear-gradient(180deg, #0b0614 0%, #07040d 100%);">
            <div style="margin:0 0 12px 0; font-family:${BODY_FONT}; font-size:12px; line-height:16px; font-weight:700; letter-spacing:3px; text-transform:uppercase; color:${COLORS.accent};">${escapeHtml(email.eyebrow)}</div>
            <h1 style="margin:0 0 26px 0; font-family:${DISPLAY_FONT}; font-size:34px; line-height:38px; font-weight:900; font-style:italic; text-transform:uppercase; letter-spacing:-0.5px; color:#ffffff;">${title}</h1>
            ${emailParagraph(`Hey, I'm <span style="color:${COLORS.accent}; font-weight:700;">Serika</span>,`)}
            <div style="font-family:${BODY_FONT}; font-size:16px; line-height:26px; color:${COLORS.text};">${email.introHtml}</div>
            ${detailsBlock}
            ${email.bodyHtml ?? ''}
            ${cta}
            <div style="margin:30px 0 0 0;">
              ${closing ? emailParagraph(closing) : ''}
              ${emailParagraph(`Kind regards,<br><span style="color:#d8b4fe; font-weight:700;">Serika</span>`, { last: true })}
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 36px 40px 36px; background-color:${COLORS.page};">
            <div style="border-top:1px solid ${COLORS.hairline}; padding-top:24px;">
              <a href="${SITE_URL}" style="text-decoration:none; font-family:${DISPLAY_FONT}; font-size:22px; line-height:26px; font-weight:800; color:#ffffff;">Serika<span style="color:#8b5cf6;">Booru</span></a>
              <div style="margin:12px 0 0 0; font-family:${BODY_FONT}; font-size:13px; line-height:20px;">${footerLinks}</div>
              ${email.reason ? `<div style="margin:10px 0 0 0; font-family:${BODY_FONT}; font-size:12px; line-height:18px; color:${COLORS.muted};">${escapeHtml(email.reason)}</div>` : ''}
            </div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}
