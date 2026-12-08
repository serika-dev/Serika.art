import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Android App',
  description: 'Get the Serika Booru Android app: browse, search and download anime art with native performance, Material Design 3 and content filters.',
  alternates: { canonical: 'https://serika.art/android-app' },
};

export default function AndroidAppLayout({ children }: { children: React.ReactNode }) {
  return children;
}
