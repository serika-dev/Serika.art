<div align="center">

# 🎨 Serika.art

**A modern, feature-rich image board platform**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-green?style=for-the-badge&logo=mongodb)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-CSS-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)

[Live Site](https://serika.art) • [Android App](https://serika.art/android-app) • [API Docs](https://serika.art/api-docs) • [Contact](https://serika.art/contact)

</div>

---

## ✨ Overview

Serika.art is a clean, modern Danbooru-style image board built from the ground up with Next.js 16. It features a beautiful responsive UI, comprehensive tagging system, user authentication via Serika Accounts, and a native Android app for mobile users.

<div align="center">

| 🖼️ Gallery | 🔍 Search | 📱 Mobile |
|:---:|:---:|:---:|
| Browse thousands of curated images | Powerful tag-based filtering | Native Android app available |

</div>

---

## 🚀 Features

### Core Platform
| Feature | Description |
|---------|-------------|
| 🎨 **Modern UI** | Beautiful, responsive design with dark mode and smooth animations |
| 🔐 **Authentication** | Secure login via Serika Accounts (accounts.serika.dev) |
| 📤 **Image Upload** | Drag-and-drop upload with automatic thumbnail generation |
| 🏷️ **Smart Tagging** | Comprehensive tag system with auto-suggestions and categories |
| 🔍 **Advanced Search** | Filter by tags, rating, AI status, date, and more |
| ⭐ **Interactions** | Upvote, downvote, favorite, and comment on images |
| 👤 **User Profiles** | Customizable profiles with upload history and favorites |
| 🤖 **AI Detection** | Mark and filter AI-generated content |

### Content Management
- **Rating System** — Safe, Questionable, and Explicit content ratings
- **Artist Pages** — Dedicated pages for artists with their full portfolio
- **Tag Wiki** — Community-maintained tag descriptions and guidelines
- **DMCA Handling** — Built-in copyright claim processing system
- **Moderation Tools** — Admin panel for content moderation and user management

### API & Integration
- **RESTful API** — Full API access for third-party integrations
- **API Keys** — Generate personal API keys for programmatic access
- **Danbooru Import** — Import metadata and images from Danbooru
- **Webhook Support** — Receive notifications for uploads and interactions

---

## 📱 Android App

A native Android app is available for mobile users:

- **[Download APK](https://serika.art/android-app)** — Get the latest release
- Built with Kotlin & Jetpack Compose
- Material You design language
- Offline favorites support
- Push notifications

---

## 🛠️ Tech Stack

<table>
<tr>
<td>

### Frontend
- **Next.js 16** — App Router & Server Components
- **React 19** — UI library
- **Tailwind CSS** — Utility-first styling
- **Framer Motion** — Animations
- **Lucide React** — Icon set

</td>
<td>

### Backend
- **MongoDB** — Document database
- **Backblaze B2** — Image storage & CDN
- **Sharp** — Image processing
- **Serika Accounts** — Authentication service

</td>
</tr>
</table>

---

## 📋 Prerequisites

- **Node.js** 18+ or **Bun** 1.0+
- **MongoDB** 6.0+ (local or Atlas)
- **Cloudflare R2** bucket (or compatible S3 storage)
- **Serika Accounts** instance for authentication

---

## ⚡ Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/serika-dev/Serika.art.git
cd Serika.art
npm install  # or: bun install
```

### 2. Configure Environment

Create `.env.local` with your credentials:

```env
# Serika Accounts
ACCOUNTS_URL=https://accounts.serika.dev
ACCOUNTS_INTERNAL_KEY=your-internal-key
NEXT_PUBLIC_ACCOUNTS_URL=https://accounts.serika.dev

# Staff: moderators and admins come from serika.moe (Admin → Staff, product `art`)
SERIKA_STAFF_KEY=your-staff-directory-key
# SERIKA_STAFF_URL=https://serika.moe/api/internal/staff/art
# The owner's Serika Account id (defaults to the current owner)
# SERIKA_ART_OWNER_ID=

# MongoDB
MONGO_URI=mongodb://localhost:27017
MONGO_DB=serika-art

# Cloudflare R2
R2_ACCOUNT_ID=your-account-id
R2_ACCESS_KEY_ID=your-access-key
R2_SECRET_ACCESS_KEY=your-secret-key
R2_BUCKET_NAME=serika-art
R2_CUSTOM_DOMAIN=cdn.yourdomain.com

# Ads (all optional). SFW slots split between Serika Ads native and ExoClick;
# NSFW slots, and SFW slots Serika Ads can't fill, are always ExoClick.
NEXT_PUBLIC_SFW_AD_ZONE_ID=5897078
NEXT_PUBLIC_NSFW_AD_ZONE_ID=5897078
NEXT_PUBLIC_SERIKA_ADS_URL=https://ads.serika.dev
NEXT_PUBLIC_SERIKA_ADS_PLACEMENT_ID=5
NEXT_PUBLIC_EXOCLICK_AD_SHARE=0.5   # share of SFW slots that go to ExoClick (0 to 1)
```

### 3. Run Development Server

```bash
npm run dev  # or: bun dev
```

Open [http://localhost:3000](http://localhost:3000) 🎉

---

## 📁 Project Structure

```
serika.art/
├── app/                    # Next.js App Router
│   ├── api/               # API routes
│   │   ├── images/        # Image CRUD operations
│   │   ├── upload/        # File upload handling
│   │   ├── tags/          # Tag management
│   │   ├── vote/          # Voting system
│   │   └── ...
│   ├── image/[id]/        # Image detail page
│   ├── artist/[tagName]/  # Artist portfolio page
│   ├── tags/              # Tag browser
│   ├── upload/            # Upload form
│   ├── admin/             # Admin dashboard
│   └── ...
│
├── components/            # React components
│   ├── ui/               # Shadcn/ui components
│   ├── Navbar.tsx        # Navigation bar
│   ├── ImageCard.tsx     # Image grid cards
│   └── ...
│
├── lib/                   # Utilities & services
│   ├── db.ts             # MongoDB connection
│   ├── r2.ts             # Cloudflare R2 client
│   ├── auth.ts           # Authentication helpers
│   └── models.ts         # TypeScript interfaces
│
├── android/              # Native Android app
│   └── ...               # Kotlin + Jetpack Compose
│
└── public/               # Static assets
```

---

## 🔌 API Reference

The public API lives under `https://serika.art/api/v1`. Full reference, with request and response examples: [serika.art/api-docs](https://serika.art/api-docs).

- **Auth:** create a key at [serika.art/api-keys](https://serika.art/api-keys) and send `Authorization: Bearer sk_serika_…` (or `X-API-Key`).
- **Rate limits:** per account, shared by all its keys: 60 requests a minute for members, 120 with Serika+, 180 for moderators. Expensive endpoints (search, uploads, autotagger, …) also have their own smaller limits; `GET /api/v1/rate_limit` shows live usage.
- **Terms:** using the API means agreeing to the [API terms](https://serika.art/api-terms). Nothing from the API may be used to train AI.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/v1/images` | List and filter images; `cursor`, `page=b<post_id>`, `before_id`/`after_id` and `created_before`/`created_after` for walking the archive |
| `GET` | `/api/v1/posts/:post_id` | One post by the number in its URL |
| `GET` | `/api/v1/posts/:post_id/comments` | A post's comments |
| `POST`/`DELETE` | `/api/v1/posts/:post_id/favorite` | Favorite or unfavorite a post |
| `POST` | `/api/v1/posts/:post_id/vote` | Upvote, downvote or clear a vote |
| `GET` | `/api/v1/comments` | Latest comments site-wide |
| `GET` | `/api/v1/images/:id` | One image by its id (dbid) |
| `POST` | `/api/v1/batch/images` | Up to 100 images by id |
| `GET` | `/api/v1/images/:id/similar` | Images sharing the most tags |
| `DELETE` | `/api/v1/images/:id` | Delete an image you own |
| `GET` | `/api/v1/search` | Search images, tags and users |
| `GET` | `/api/v1/trending` | Top posts of the day, week or month |
| `POST` | `/api/v1/upload` | Upload an image (moderators and above) |
| `POST` | `/api/v1/autotag` | Predict tags and a rating for an image |
| `POST` | `/api/v1/images/:id/autotag` | Predict (and optionally add) tags for a post |
| `GET` | `/api/v1/tags`, `/api/v1/tags/:name` | List tags, or one tag with samples |
| `GET` | `/api/v1/tags/autocomplete`, `/api/v1/tags/:name/related` | Tag suggestions and co-occurring tags |
| `GET` | `/api/v1/artists`, `/api/v1/artists/:name` | Artist profiles |
| `GET` | `/api/v1/users`, `/api/v1/users/:id`, `/api/v1/users/:id/uploads` | User directory, profiles and uploads |
| `GET` | `/api/v1/me`, `/api/v1/me/favorites`, `/api/v1/rate_limit` | Your account, favorites and live rate limits |
| `GET` | `/api/v1/random` | Random image metadata |
| `GET` | `/api/v1/random/:w/:h/image.png` | A random image file, no key needed |
| `GET` | `/api/v1/stats` | Site totals, no key needed |

The routes under `/api/*` without `v1` are the website's own session-based endpoints and may change at any time.

The endpoint list for the docs page is in `app/api-docs/endpoints.ts`; keep it, `app/api/v1/route.ts` and this table in step when routes change.

---

## 🚀 Deployment

### Vercel (Recommended)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/serika-dev/Serika.art)

1. Click the button above or import from GitHub
2. Configure environment variables
3. Deploy!

### Self-Hosted

```bash
# Build
npm run build

# Start production server
npm start

# Or with PM2
pm2 start npm --name "serika-art" -- start
```

### Docker

```bash
docker build -t serika-art .
docker run -p 3000:3000 --env-file .env serika-art
```

---

## 🔧 Troubleshooting

<details>
<summary><strong>Backblaze B2 Upload Issues</strong></summary>

If you encounter upload failures:
- Verify B2 application key ID and secret are correct
- Ensure bucket name and endpoint are properly configured
- Use Node.js 18+ for better TLS support
- Check firewall/VPN isn't blocking Backblaze
- Verify bucket CORS settings allow your domain

</details>

<details>
<summary><strong>MongoDB Connection Issues</strong></summary>

- Ensure MongoDB is running: `systemctl status mongod`
- Verify `MONGO_URI` format: `mongodb://localhost:27017`
- Check database user permissions if using authentication

</details>

<details>
<summary><strong>Authentication Problems</strong></summary>

- Verify Serika Accounts is accessible at `ACCOUNTS_URL`
- Ensure `ACCOUNTS_INTERNAL_KEY` matches your configuration
- Clear browser cookies and try logging in again

</details>

---

## 🤝 Contributing

While this project uses a source-available license that restricts commercial use, we welcome:

- 🐛 Bug reports and feature requests via [Issues](https://github.com/serika-dev/Serika.art/issues)
- 📝 Documentation improvements
- 🌐 Translation contributions

Please read the [LICENSE](LICENSE) carefully before contributing.

---

## 📄 License

**Source Available License**

This software is provided for **viewing, educational, and personal use**. You may:
- ✅ View and study the source code
- ✅ Fork for personal, non-commercial experimentation
- ✅ Deploy locally on your private network (not exposed to the internet)
- ✅ Submit bug reports and suggestions

You may **NOT**:
- ❌ Use this software for commercial purposes
- ❌ Deploy this software publicly on the internet
- ❌ Use tunneling services (ngrok, Cloudflare Tunnel, etc.) to expose it
- ❌ Redistribute or sublicense this software
- ❌ Create derivative works for distribution

See the full [LICENSE](LICENSE) file for complete terms.

---

<div align="center">

**Built with ❤️ by the Serika team**

[Website](https://serika.art) • [Twitter](https://twitter.com/serikaart) • [Discord](https://discord.gg/5s2zgwn35y)

</div>
