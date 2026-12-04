import nodemailer from 'nodemailer';
import { renderBrandEmail, emailHeading, emailParagraph, emailLink, emailFigures, emailLines, emailCode, escapeHtml, DISCORD_INVITE_URL } from '@/lib/emailLayout';
import { API_TERMS_UPDATED } from '@/lib/apiTerms';

const transporter = nodemailer.createTransport({
  host: process.env.AWS_EMAIL_ENDPOINT,
  port: parseInt(process.env.AWS_EMAIL_SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.AWS_EMAIL_SMTP_USERNAME,
    pass: process.env.AWS_EMAIL_PASS,
  },
});

interface EmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
  replyTo?: string;
}

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  try {
    await transporter.sendMail({
      from: options.from || 'Serika <no-reply@serika.email>',
      to: Array.isArray(options.to) ? options.to.join(', ') : options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
      replyTo: options.replyTo,
    });
    return true;
  } catch (error) {
    console.error('Failed to send email:', error);
    return false;
  }
}

// Email templates
export const emailTemplates = {
  apiTermsUpdated: (username: string) => {
    const name = escapeHtml(username);
    const docs = (anchor: string) => `https://serika.art/api-docs#${anchor}`;

    // Shown as "label  description" lines, in the email and in the plain-text version
    const endpoints: Array<[string, string, string]> = [
      ['GET /posts/:post_id', 'any post by the number in its URL', 'get-post'],
      ['GET /posts/:post_id/comments', "a post's comments, oldest or newest first", 'post-comments'],
      ['POST /posts/:post_id/favorite', 'favorite a post (DELETE to remove it)', 'favorite-post'],
      ['POST /posts/:post_id/vote', 'upvote, downvote or clear your vote', 'vote-post'],
      ['GET /users/:id/uploads', "page through someone's uploads", 'user-uploads'],
      ['GET /tags/autocomplete', 'tag suggestions as you type', 'tag-autocomplete'],
      ['GET /tags/:name/related', 'tags that often appear together', 'related-tags'],
      ['GET /comments', 'the latest comments across the site', 'list-comments'],
      ['GET /me and /rate_limit', 'your account, key and live limits', 'me'],
      ['GET /search, /trending', 'search everything, or see what is popular', 'search'],
      ['GET /artists', 'artist profiles, bios and links', 'list-artists'],
    ];
    const bucketLimits: Array<[string, string]> = [
      ['Text search', '30 a minute'],
      ['Similar images', '30 a minute'],
      ['Bulk fetch', '20 a minute'],
      ['Votes, favorites, edits', '30 a minute'],
      ['Autotagger', '15 a minute'],
      ['Uploads and deletes', '10 a minute'],
    ];

    return {
      subject: 'Our API terms have changed',
      html: renderBrandEmail({
        eyebrow: 'Serika.art API',
        title: 'Our API terms have changed',
        preheader: 'Stricter AI training rules, rate limits per account, and a lot of new endpoints. Your keys keep working.',
        introHtml: emailParagraph(
          `${name}, you have a Serika.art API key, so here's everything that changed in the ${emailLink('https://serika.art/api-terms', 'API Terms of Use')} and the API itself, and what (if anything) you need to do.`
        ),
        details: [
          { label: 'Effective', value: API_TERMS_UPDATED },
          { label: 'Applies to', value: 'every API key and every request, with or without a key' },
          { label: 'Your keys', value: 'keep working, nothing to change unless you train AI' },
        ],
        bodyHtml: [
          emailHeading('Stricter rules on AI training'),
          emailParagraph(
            `Using Serika content to train AI was already against our ${emailLink('https://serika.dev/terms', 'Terms of Service')}. The API terms now spell it out and go further: nothing you get from the API may be used to train, fine-tune or improve an AI or machine learning model. That includes image generators, LoRAs, embeddings and vision or language models, and it covers images, thumbnails, tags, descriptions and every other field.`
          ),
          emailParagraph(
            `It now also explicitly covers the steps around training: you may not build, add to or sell a dataset meant for training, use the API to caption or label training data, or hand the content to anyone who will. It doesn't matter whether the use is commercial, academic or personal, or whether you store the files. Keys used for any of this are revoked and the account banned.`
          ),
          emailParagraph(
            `Still welcome: bots, galleries, apps, browser extensions and search tools that help people find and share art on Serika.art. Link back to the post, keep the artist tags with it, and you're good. Running the autotagger on your own uploads is fine too.`
          ),

          emailHeading('New rate limits'),
          emailParagraph(
            `Limits used to be set per key. They now belong to your account: all your keys share one budget, so making more keys no longer buys more requests. Your limit follows your rank or Serika+ plan on its own, so upgrading takes effect within minutes.`
          ),
          emailFigures([
            { value: '60', caption: 'requests a minute for members' },
            { value: '120', caption: 'a minute with Serika+' },
            { value: '180', caption: 'a minute for moderators' },
          ]),
          emailParagraph(
            `Like on Danbooru, the expensive endpoints also have a smaller limit of their own. Each request counts against both. For members:`
          ),
          emailLines(bucketLimits.map(([label, value]) => ({ label, html: escapeHtml(value) }))),
          emailParagraph(
            `Going over returns ${emailCode('429 RATE_LIMITED')} with a ${emailCode('Retry-After')} header telling you how many seconds to wait. Check where you stand any time with ${emailCode('GET /api/v1/rate_limit')}. The endpoints that need no key, like the random image link, are now limited per IP address instead.`
          ),

          emailHeading('New endpoints'),
          emailParagraph(
            `The API grew a lot. The new ${emailCode('/posts')} endpoints take the post number from site URLs, so you never have to deal with internal ids again:`
          ),
          emailLines(endpoints.map(([path, what, anchor]) => ({ label: path, html: `${escapeHtml(what)} · ${emailLink(docs(anchor), 'docs')}` }))),
          emailParagraph(
            `Commenting, favorites and votes use new scopes (${emailCode('comments:read')}, ${emailCode('favorites:read')}, ${emailCode('favorites:write')}, ${emailCode('votes:write')}). Older keys don't have them, so make a new key on the ${emailLink('https://serika.art/api-keys', 'API keys page')} if you want to use those.`
          ),

          emailHeading('Faster, and better documented'),
          emailParagraph(
            `Every endpoint now answers in under a second. Similar images and single tags used to time out after 45 seconds; text search went from up to 30 seconds to about one. Walking the archive is fast at any depth: jump straight to old posts Danbooru style with ${emailCode('page=b100000')}, filter by upload date with ${emailCode('created_before')} and ${emailCode('created_after')}, or follow the new ${emailCode('cursor')}.`
          ),
          emailParagraph(
            `The ${emailLink('https://serika.art/api-docs', 'API docs')} are rewritten from the ground up, checked against the code, with a request and response example for every endpoint in cURL, JavaScript and Python.`
          ),

          emailHeading('What you need to do'),
          emailLines([
            { label: 'Read the terms', html: `the new ${emailLink('https://serika.art/api-terms', 'API Terms of Use')} take two minutes` },
            { label: 'Handle 429s', html: `wait for ${emailCode('Retry-After')} seconds, then retry` },
            { label: 'New key', html: 'only if you want comments, favorites or votes' },
          ]),
        ].join(''),
        cta: { url: 'https://serika.art/api-terms', label: 'Read the API terms' },
        closingHtml: `Using the API from today means you accept the new terms. Questions, or not sure whether your project is allowed? Ask us on ${emailLink(DISCORD_INVITE_URL, 'Discord')} before you build it.`,
        reason: "You're getting this because you have a Serika.art API key.",
      }),
      text: [
        `Hey, I'm Serika,`,
        `${username}, you have a Serika.art API key, so here's everything that changed in the API Terms of Use (https://serika.art/api-terms) and the API itself.`,
        `Effective: ${API_TERMS_UPDATED}\nApplies to: every API key and every request\nYour keys: keep working, nothing to change unless you train AI`,
        `STRICTER RULES ON AI TRAINING\nUsing Serika content to train AI was already against our Terms of Service (https://serika.dev/terms). The API terms now spell it out and go further: nothing you get from the API may be used to train, fine-tune or improve an AI or machine learning model, or to build, add to or sell a dataset for one. That covers images, thumbnails, tags and every other field, for any purpose. Keys used for this are revoked and the account banned. Bots, galleries and apps that link back to the post and keep the artist tags are still welcome.`,
        `NEW RATE LIMITS\nLimits now belong to your account and are shared by all your keys: 60 requests a minute for members, 120 with Serika+, 180 for moderators. Expensive endpoints also have their own limit:\n${bucketLimits.map(([l, v]) => `- ${l}: ${v}`).join('\n')}\nGoing over returns 429 RATE_LIMITED with a Retry-After header. Check your usage with GET /api/v1/rate_limit.`,
        `NEW ENDPOINTS\n${endpoints.map(([path, what]) => `- ${path}: ${what}`).join('\n')}\nComments, favorites and votes need new scopes, so make a new key at https://serika.art/api-keys to use them.`,
        `FASTER, AND BETTER DOCUMENTED\nEvery endpoint now answers in under a second. Jump to old posts with page=b100000, or filter by upload date with created_before and created_after. The docs are rewritten with examples for every endpoint: https://serika.art/api-docs`,
        `Using the API from today means you accept the new terms. Questions? Ask us on Discord: ${DISCORD_INVITE_URL}`,
        `Kind regards,\nSerika`,
        `You're getting this because you have a Serika.art API key.`,
      ].join('\n\n'),
    };
  },

  contactConfirmation: (name: string, subject: string) => ({
    subject: `We received your message - ${subject}`,
    text: `Hi ${name},\n\nThank you for reaching out to us. We've received your message regarding "${subject}" and will get back to you as soon as possible.\n\nOur team typically responds within 24-48 hours. If your matter is urgent, please note that in your message.\n\nThis is an automated confirmation. Please do not reply to this email.\n\n— The Serika Team`,
  }),

  contactNotification: (name: string, email: string, subject: string, message: string, category: string) => ({
    subject: `[Contact] ${category}: ${subject}`,
    text: `New Contact Form Submission\n\nFrom: ${name}\nEmail: ${email}\nCategory: ${category}\nSubject: ${subject}\n\nMessage:\n${message}`,
  }),

  dmcaConfirmation: (name: string) => ({
    subject: 'DMCA Takedown Request Received - Serika',
    text: `DMCA Request Received\n\nDear ${name},\n\nWe have received your DMCA takedown request and will review it within 24-48 hours.\n\nIf your request is valid and complete, we will remove the infringing content and notify you once the action has been taken.\n\nIf we need additional information, we will contact you at this email address.\n\nFor questions about your DMCA request, please contact legal@serika.dev\n\n— The Serika Legal Team`,
  }),

  claimApproved: (username: string, artistName: string) => ({
    subject: `Your Artist Claim Has Been Approved - ${artistName}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #10b981 0%, #059669 100%); padding: 30px; border-radius: 16px 16px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">✅ Claim Approved!</h1>
        </div>
        <div style="background: #18181b; padding: 30px; border-radius: 0 0 16px 16px; color: #e4e4e7;">
          <p style="font-size: 16px; margin-bottom: 20px;">Hi <strong>${username}</strong>,</p>
          <p style="font-size: 16px; margin-bottom: 20px;">Great news! Your claim for <strong style="color: #10b981;">${artistName}</strong> has been <strong>approved</strong>.</p>
          <p style="font-size: 14px; margin-bottom: 20px; color: #a1a1aa;">You can now:</p>
          <ul style="font-size: 14px; color: #a1a1aa; padding-left: 20px;">
            <li>Edit your artist profile and add information</li>
            <li>Update your wiki page</li>
            <li>Add social links and commission info</li>
            <li>Customize your artist banner and avatar</li>
          </ul>
          <div style="text-align: center; margin-top: 30px;">
            <a href="https://serika.art/artist/${encodeURIComponent(artistName.replace(/ /g, '_'))}" style="background: #ec4899; color: white; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; display: inline-block;">View Your Artist Page</a>
          </div>
          <p style="font-size: 12px; color: #71717a; margin-top: 30px; text-align: center;">Thank you for being part of Serika!</p>
        </div>
      </div>
    `,
    text: `Hi ${username},\n\nGreat news! Your claim for "${artistName}" has been approved.\n\nYou can now edit your artist profile, update your wiki page, add social links, and customize your banner and avatar.\n\nView your artist page: https://serika.art/artist/${encodeURIComponent(artistName.replace(/ /g, '_'))}\n\n— The Serika Team`,
  }),

  claimRejected: (username: string, artistName: string, reason?: string) => ({
    subject: `Artist Claim Update - ${artistName}`,
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: linear-gradient(135deg, #ef4444 0%, #dc2626 100%); padding: 30px; border-radius: 16px 16px 0 0; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 24px;">Claim Not Approved</h1>
        </div>
        <div style="background: #18181b; padding: 30px; border-radius: 0 0 16px 16px; color: #e4e4e7;">
          <p style="font-size: 16px; margin-bottom: 20px;">Hi <strong>${username}</strong>,</p>
          <p style="font-size: 16px; margin-bottom: 20px;">Unfortunately, your claim for <strong>${artistName}</strong> was not approved.</p>
          ${reason ? `<div style="background: #27272a; padding: 15px; border-radius: 8px; margin-bottom: 20px;"><p style="font-size: 14px; color: #a1a1aa; margin: 0;"><strong>Reviewer Notes:</strong> ${reason}</p></div>` : ''}
          <p style="font-size: 14px; margin-bottom: 20px; color: #a1a1aa;">Common reasons for rejection include:</p>
          <ul style="font-size: 14px; color: #a1a1aa; padding-left: 20px;">
            <li>Insufficient proof of identity</li>
            <li>Verification method not completed correctly</li>
            <li>Artist tag doesn't match the claimed account</li>
          </ul>
          <p style="font-size: 14px; color: #a1a1aa; margin-top: 20px;">You can submit a new claim with additional verification if you believe this was an error.</p>
          <p style="font-size: 12px; color: #71717a; margin-top: 30px; text-align: center;">If you have questions, contact us at support@serika.dev</p>
        </div>
      </div>
    `,
    text: `Hi ${username},\n\nUnfortunately, your claim for "${artistName}" was not approved.${reason ? `\n\nReviewer Notes: ${reason}` : ''}\n\nCommon reasons for rejection include:\n- Insufficient proof of identity\n- Verification method not completed correctly\n- Artist tag doesn't match the claimed account\n\nYou can submit a new claim with additional verification if you believe this was an error.\n\nIf you have questions, contact us at support@serika.dev\n\n— The Serika Team`,
  }),
};
