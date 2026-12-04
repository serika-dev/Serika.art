import type { ComponentType } from 'react';
import { BookOpen, Coffee, Globe, Heart, Link2, MessageCircle, Palette, ShoppingBag, Store } from 'lucide-react';
import {
  SiArtstation, SiBilibili, SiBluesky, SiBuymeacoffee, SiCarrd, SiDeviantart, SiDiscord, SiFacebook, SiGumroad,
  SiInstagram, SiItchdotio, SiKofi, SiLine, SiLinktree, SiMastodon, SiMisskey, SiNaver, SiNiconico, SiPatreon,
  SiPixiv, SiSinaweibo, SiThreads, SiTiktok, SiTumblr, SiTwitch, SiWebtoon, SiX, SiYoutube,
} from 'react-icons/si';

// Every link platform an artist profile can list, in display order. The key is
// what's stored in artists.socials (existing keys keep their names).

export interface SocialPlatform {
  key: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Tailwind classes for the link button */
  color: string;
  /** Recognises a pasted URL as this platform */
  match?: RegExp;
  placeholder: string;
}

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  { key: 'twitter', label: 'X (Twitter)', icon: SiX, color: 'bg-black', match: /^https?:\/\/(www\.|mobile\.)?(twitter|x)\.com\//i, placeholder: 'https://x.com/handle' },
  { key: 'bluesky', label: 'Bluesky', icon: SiBluesky, color: 'bg-[#0085ff]', match: /^https?:\/\/bsky\.app\//i, placeholder: 'https://bsky.app/profile/handle' },
  { key: 'pixiv', label: 'pixiv', icon: SiPixiv, color: 'bg-[#0096fa]', match: /^https?:\/\/(www\.)?pixiv\.net\/(en\/)?users?\//i, placeholder: 'https://www.pixiv.net/users/123' },
  { key: 'fanbox', label: 'pixivFANBOX', icon: SiPixiv, color: 'bg-[#0096fa]/80', match: /^https?:\/\/([\w-]+\.)?fanbox\.cc/i, placeholder: 'https://name.fanbox.cc' },
  { key: 'fantia', label: 'Fantia', icon: Heart, color: 'bg-[#ea4c89]', match: /^https?:\/\/(www\.)?fantia\.jp\//i, placeholder: 'https://fantia.jp/fanclubs/123' },
  { key: 'patreon', label: 'Patreon', icon: SiPatreon, color: 'bg-[#ff424d]', match: /^https?:\/\/(www\.)?patreon\.com\//i, placeholder: 'https://patreon.com/name' },
  { key: 'kofi', label: 'Ko-fi', icon: SiKofi, color: 'bg-[#29abe0]', match: /^https?:\/\/(www\.)?ko-fi\.com\//i, placeholder: 'https://ko-fi.com/name' },
  { key: 'buymeacoffee', label: 'Buy Me a Coffee', icon: SiBuymeacoffee, color: 'bg-[#ffdd00] text-black', match: /^https?:\/\/(www\.)?buymeacoffee\.com\//i, placeholder: 'https://buymeacoffee.com/name' },
  { key: 'subscribestar', label: 'SubscribeStar', icon: Heart, color: 'bg-[#009688]', match: /^https?:\/\/(www\.)?subscribestar\.(com|adult)\//i, placeholder: 'https://subscribestar.adult/name' },
  { key: 'skeb', label: 'Skeb', icon: Palette, color: 'bg-[#00c2b8]', match: /^https?:\/\/(www\.)?skeb\.jp\//i, placeholder: 'https://skeb.jp/@handle' },
  { key: 'vgen', label: 'VGen', icon: Palette, color: 'bg-[#7c5cff]', match: /^https?:\/\/(www\.)?vgen\.co\//i, placeholder: 'https://vgen.co/name' },
  { key: 'booth', label: 'BOOTH', icon: Store, color: 'bg-[#fc4d50]', match: /^https?:\/\/([\w-]+\.)?booth\.pm/i, placeholder: 'https://name.booth.pm' },
  { key: 'gumroad', label: 'Gumroad', icon: SiGumroad, color: 'bg-[#ff90e8] text-black', match: /^https?:\/\/([\w-]+\.)?gumroad\.com/i, placeholder: 'https://name.gumroad.com' },
  { key: 'itchio', label: 'itch.io', icon: SiItchdotio, color: 'bg-[#fa5c5c]', match: /^https?:\/\/([\w-]+\.)?itch\.io/i, placeholder: 'https://name.itch.io' },
  { key: 'dlsite', label: 'DLsite', icon: ShoppingBag, color: 'bg-[#052a83]', match: /^https?:\/\/(www\.)?dlsite\.com\//i, placeholder: 'https://www.dlsite.com/…' },
  { key: 'cien', label: 'Ci-en', icon: Coffee, color: 'bg-[#f08300]', match: /^https?:\/\/ci-en\.(dlsite\.com|net|jp)\//i, placeholder: 'https://ci-en.dlsite.com/creator/123' },
  { key: 'youtube', label: 'YouTube', icon: SiYoutube, color: 'bg-red-600', match: /^https?:\/\/((www|m)\.)?(youtube\.com|youtu\.be)\//i, placeholder: 'https://youtube.com/@handle' },
  { key: 'niconico', label: 'Niconico', icon: SiNiconico, color: 'bg-[#252525]', match: /^https?:\/\/([\w-]+\.)?(nicovideo\.jp|nico\.ms)/i, placeholder: 'https://www.nicovideo.jp/user/123' },
  { key: 'twitch', label: 'Twitch', icon: SiTwitch, color: 'bg-[#9146ff]', match: /^https?:\/\/(www\.)?twitch\.tv\//i, placeholder: 'https://twitch.tv/name' },
  { key: 'tiktok', label: 'TikTok', icon: SiTiktok, color: 'bg-[#111] ring-1 ring-white/10', match: /^https?:\/\/(www\.)?tiktok\.com\//i, placeholder: 'https://tiktok.com/@handle' },
  { key: 'instagram', label: 'Instagram', icon: SiInstagram, color: 'bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af]', match: /^https?:\/\/(www\.)?instagram\.com\//i, placeholder: 'https://instagram.com/handle' },
  { key: 'facebook', label: 'Facebook', icon: SiFacebook, color: 'bg-[#1877f2]', match: /^https?:\/\/(www\.|m\.)?(facebook|fb)\.com\//i, placeholder: 'https://facebook.com/name' },
  { key: 'threads', label: 'Threads', icon: SiThreads, color: 'bg-black', match: /^https?:\/\/(www\.)?threads\.(net|com)\//i, placeholder: 'https://threads.net/@handle' },
  { key: 'misskey', label: 'Misskey', icon: SiMisskey, color: 'bg-[#86b300]', match: /^https?:\/\/misskey\.(io|art|design)\//i, placeholder: 'https://misskey.io/@handle' },
  { key: 'mastodon', label: 'Mastodon', icon: SiMastodon, color: 'bg-[#6364ff]', placeholder: 'https://mastodon.social/@handle' },
  { key: 'tumblr', label: 'Tumblr', icon: SiTumblr, color: 'bg-[#36465d]', match: /^https?:\/\/([\w-]+\.)?tumblr\.com/i, placeholder: 'https://name.tumblr.com' },
  { key: 'deviantart', label: 'DeviantArt', icon: SiDeviantart, color: 'bg-[#05cc47]', match: /^https?:\/\/(www\.)?deviantart\.com\//i, placeholder: 'https://deviantart.com/name' },
  { key: 'artstation', label: 'ArtStation', icon: SiArtstation, color: 'bg-[#13aff0]', match: /^https?:\/\/(www\.)?artstation\.com\//i, placeholder: 'https://artstation.com/name' },
  { key: 'newgrounds', label: 'Newgrounds', icon: Globe, color: 'bg-[#f7941d]', match: /^https?:\/\/([\w-]+\.)?newgrounds\.com/i, placeholder: 'https://name.newgrounds.com' },
  { key: 'webtoon', label: 'WEBTOON', icon: SiWebtoon, color: 'bg-[#00d564] text-black', match: /^https?:\/\/(www\.)?webtoons\.com\//i, placeholder: 'https://www.webtoons.com/…' },
  { key: 'poipiku', label: 'Poipiku', icon: Palette, color: 'bg-[#5fb1e6]', match: /^https?:\/\/(www\.)?poipiku\.com\//i, placeholder: 'https://poipiku.com/123/' },
  { key: 'line', label: 'LINE Stickers', icon: SiLine, color: 'bg-[#06c755]', match: /^https?:\/\/(store\.line\.me|line\.me)\//i, placeholder: 'https://store.line.me/…' },
  { key: 'discord', label: 'Discord', icon: SiDiscord, color: 'bg-[#5865f2]', match: /^https?:\/\/(www\.)?(discord\.gg|discord\.com\/invite)\//i, placeholder: 'https://discord.gg/invite' },
  { key: 'bilibili', label: 'Bilibili', icon: SiBilibili, color: 'bg-[#00a1d6]', match: /^https?:\/\/(space\.|www\.)?bilibili\.com/i, placeholder: 'https://space.bilibili.com/123' },
  { key: 'weibo', label: 'Weibo', icon: SiSinaweibo, color: 'bg-[#e6162d]', match: /^https?:\/\/(www\.)?weibo\.(com|cn)\//i, placeholder: 'https://weibo.com/u/123' },
  { key: 'naver', label: 'Naver Blog', icon: SiNaver, color: 'bg-[#03c75a]', match: /^https?:\/\/(m\.)?blog\.naver\.com\//i, placeholder: 'https://blog.naver.com/name' },
  { key: 'linktree', label: 'Linktree', icon: SiLinktree, color: 'bg-[#43e55e] text-black', match: /^https?:\/\/(www\.)?linktr\.ee\//i, placeholder: 'https://linktr.ee/name' },
  { key: 'litlink', label: 'lit.link', icon: Link2, color: 'bg-[#ff6f61]', match: /^https?:\/\/(www\.)?lit\.link\//i, placeholder: 'https://lit.link/name' },
  { key: 'carrd', label: 'Carrd', icon: SiCarrd, color: 'bg-pink-500', match: /^https?:\/\/[\w-]+\.carrd\.co/i, placeholder: 'https://name.carrd.co' },
  { key: 'blog', label: 'Blog', icon: BookOpen, color: 'bg-zinc-700', placeholder: 'https://…' },
  { key: 'website', label: 'Website', icon: Globe, color: 'bg-purple-500', placeholder: 'https://…' },
];

const BY_KEY = new Map(SOCIAL_PLATFORMS.map((p) => [p.key, p]));
const FALLBACK: SocialPlatform = { key: 'other', label: 'Link', icon: MessageCircle, color: 'bg-zinc-700', placeholder: 'https://…' };

/** The platform a URL belongs to, if it's a known one. */
export function platformForUrl(url: string): SocialPlatform | undefined {
  const u = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  return SOCIAL_PLATFORMS.find((p) => p.match?.test(u));
}

/** How to show a stored link: its key's platform, or one guessed from the URL for generic keys. */
export function platformFor(key: string, url: string): SocialPlatform {
  const own = BY_KEY.get(key);
  if (own && key !== 'website' && key !== 'blog') return own;
  return platformForUrl(url) ?? own ?? FALLBACK;
}

/** Stored socials in display order (known platforms first, unknown keys after). */
export function orderedSocials(socials: Record<string, string | undefined> | null | undefined): [string, string][] {
  const entries = Object.entries(socials || {}).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].trim() !== '');
  const rank = (k: string) => {
    const i = SOCIAL_PLATFORMS.findIndex((p) => p.key === k);
    return i === -1 ? SOCIAL_PLATFORMS.length : i;
  };
  return entries.sort((a, b) => rank(a[0]) - rank(b[0]));
}

/** A short label for a link button: the handle or last path part, else the platform name. */
export function socialDisplayText(platform: SocialPlatform, url: string): string {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const host = u.hostname.replace(/^www\./, '');
    const sub = host.split('.')[0];
    if (['carrd', 'booth', 'fanbox', 'gumroad', 'itchio', 'tumblr', 'newgrounds'].includes(platform.key) && sub && !['booth', 'fanbox', 'gumroad', 'itch', 'tumblr', 'newgrounds'].includes(sub)) return sub;
    const parts = u.pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    if (last && !/^(c|user|users|profile|en|u|fanclubs|creator)$/i.test(last)) return decodeURIComponent(last).replace(/\.(html?|php)$/i, '');
    if (platform.key === 'website' || platform.key === 'blog') return host;
  } catch {}
  return platform.label;
}

/** Platforms grouped for the link editor (every platform appears once). */
export const SOCIAL_GROUPS: { label: string; keys: string[] }[] = [
  { label: 'Social', keys: ['twitter', 'bluesky', 'instagram', 'tiktok', 'facebook', 'threads', 'misskey', 'mastodon', 'tumblr', 'weibo', 'discord'] },
  { label: 'Art & portfolio', keys: ['pixiv', 'deviantart', 'artstation', 'newgrounds', 'poipiku', 'webtoon'] },
  { label: 'Support & commissions', keys: ['fanbox', 'fantia', 'patreon', 'kofi', 'buymeacoffee', 'subscribestar', 'skeb', 'vgen'] },
  { label: 'Shops', keys: ['booth', 'gumroad', 'itchio', 'dlsite', 'cien', 'line'] },
  { label: 'Video & streaming', keys: ['youtube', 'niconico', 'twitch', 'bilibili'] },
  { label: 'Link pages & sites', keys: ['linktree', 'litlink', 'carrd', 'naver', 'blog', 'website'] },
];

export function platformByKey(key: string): SocialPlatform | undefined {
  return BY_KEY.get(key);
}
