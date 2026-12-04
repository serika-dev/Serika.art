import { NextRequest, NextResponse } from 'next/server';

export const revalidate = 30;

/**
 * Better Stack's badge is white text on a transparent page. Chrome paints an
 * opaque white canvas behind a cross-origin frame when this site is
 * color-scheme: dark, so the label disappears. Serving the same HTML from
 * our origin lets the frame stay transparent and the text stay readable.
 */
export async function GET(request: NextRequest) {
  const theme = request.nextUrl.searchParams.get('theme') === 'light' ? 'light' : 'dark';
  // size=sm: 12px muted label and a smaller dot, to sit in a line of small text
  const small = request.nextUrl.searchParams.get('size') === 'sm';

  let upstream: Response;
  try {
    upstream = await fetch(`https://status.serika.dev/badge?theme=${theme}`, {
      next: { revalidate: 30 },
    });
  } catch {
    return new NextResponse('Status badge unavailable', { status: 502 });
  }
  if (!upstream.ok) {
    return new NextResponse('Status badge unavailable', { status: upstream.status });
  }

  let html = (await upstream.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const smallCss = small
    ? `a{height:24px!important;padding:0 6px 0 0!important}svg{width:13px!important;height:13px!important;margin-right:6px!important}a div{font:400 12px/1 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif!important;color:${theme === 'dark' ? '#a1a1aa' : '#52525b'}!important}a:hover div{color:${theme === 'dark' ? '#fff' : '#18181b'}!important}a:hover{background:transparent!important}`
    : '';
  const fix = `<meta name="color-scheme" content="${theme}"><style>html,body{background:transparent!important;margin:0;color-scheme:${theme}}${smallCss}</style>`;
  html = html.includes('</head>') ? html.replace('</head>', `${fix}</head>`) : `${fix}${html}`;

  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=30',
    },
  });
}
