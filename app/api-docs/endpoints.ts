export type Param = { name: string; type: string; required?: boolean; default?: string; description: string };
export type Endpoint = {
  id: string; method: 'GET'|'POST'|'PUT'|'PATCH'|'DELETE'; path: string; title: string;
  description: string; longDescription?: string; auth: boolean; permission?: string;
  params?: Param[]; body?: Param[]; headers?: Param[];
  responseExample: string; errorCodes?: { code: number; meaning: string }[];
  notes?: string[]; curlExample?: string;
};

export const endpoints: Endpoint[] = [
  {
    id: 'list-images', method: 'GET', path: '/api/v1/images', title: 'List Images',
    description: 'Retrieve a paginated list of images with advanced filtering, tag constraints, and sorting.',
    longDescription: 'Returns public, non-deleted, non-unlisted images. Supports multi-tag intersection filtering (all specified tags must match), rating filters, AI content filtering, dimension constraints, post id ranges and text search across tags, descriptions and usernames. Results include tags and engagement stats. To walk the whole archive, follow next_cursor instead of raising page.',
    auth: true, permission: 'images:read',
    params: [
      { name: 'page', type: 'integer | string', default: '1', description: 'Page number, or Danbooru style b<post_id> / a<post_id>: page=b100000 lists the posts just below post 100000 (highest first), page=a100000 the ones just above it (lowest first). Follow next_cursor from there.' },
      { name: 'limit', type: 'integer', default: '20', description: 'Results per page. Min: 1, Max: 100.' },
      { name: 'tags', type: 'string', description: 'Comma-separated tag names. Only images matching ALL tags are returned (intersection).' },
      { name: 'ratings', type: 'string', default: 'safe', description: 'Comma-separated ratings: safe, sensitive, questionable, explicit. Sensitive is suggestive but not explicit.' },
      { name: 'sort', type: 'string', default: 'newest', description: 'Sort order: newest, oldest, id (post_id ascending), id_desc, popular, favorites, views, random.' },
      { name: 'after_id', type: 'integer', description: 'Only posts with a post_id greater than this. With sort=id, starts the listing at that point in the archive.' },
      { name: 'before_id', type: 'integer', description: 'Only posts with a post_id less than this.' },
      { name: 'created_after', type: 'date', description: 'Only posts uploaded on or after this date (2026-01-31, UTC) or ISO timestamp.' },
      { name: 'created_before', type: 'date', description: 'Only posts uploaded on or before this date (the whole day counts) or up to this ISO timestamp.' },
      { name: 'cursor', type: 'integer', description: 'With sort=newest, oldest, id or id_desc: the next_cursor from the previous response. Returns the page after it and ignores page. Use this to walk the whole listing; it stays fast where deep page numbers get slow.' },
      { name: 'ai', type: 'boolean', description: 'Set to true to only return AI-generated images.' },
      { name: 'q', type: 'string', description: 'Case-insensitive substring search: matches descriptions, uploader usernames, and posts with any of the 50 most-used tags whose names contain q.' },
      { name: 'user_id', type: 'string', description: 'Filter by uploader user ID.' },
      { name: 'min_width', type: 'integer', default: '0', description: 'Minimum image width in pixels.' },
      { name: 'min_height', type: 'integer', default: '0', description: 'Minimum image height in pixels.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "6172269",
      "dbid": "6172269",
      "post_id": 3086270,
      "url": "https://cdn.serika.art/uploads/image.jpg",
      "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
      "width": 1920, "height": 1080,
      "file_size": 333250,
      "content_type": "image/jpeg",
      "rating": "safe",
      "is_ai_generated": false,
      "source": "https://www.pixiv.net/artworks/123",
      "description": null,
      "tags": [
        { "name": "landscape", "type": "general" },
        { "name": "sunset", "type": "general" }
      ],
      "stats": { "upvotes": 42, "downvotes": 2, "favorites": 15, "views": 1337 },
      "user": { "id": "abc123", "username": "artist" },
      "created_at": "2026-01-15T12:00:00.000Z",
      "updated_at": "2026-01-16T08:30:00.000Z"
    }
  ],
  "meta": {
    "timestamp": "2026-12-04T12:00:00.000Z",
    "pagination": { "page": 1, "limit": 20, "total": 2535893, "pages": 126795, "has_next": true, "has_prev": false, "next_cursor": 3086270 }
  }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_CURSOR: cursor is not a post_id, or sort is not newest, oldest, id or id_desc' },
      { code: 400, meaning: 'INVALID_ID: after_id or before_id is not a post_id' },
      { code: 400, meaning: 'INVALID_DATE: created_after or created_before is not a date' },
      { code: 404, meaning: 'TAG_NOT_FOUND: some of the tags exist and some don\'t (if none exist you get an empty list)' },
    ],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/images?page=1&limit=20&tags=landscape,nature&sort=popular"`,
    notes: [
      'To go through posts from oldest to newest, request sort=oldest&limit=100, then pass each response\'s meta.pagination.next_cursor as cursor until it is null.',
      'To start from a known post, use sort=id&after_id=<post_id> and keep following next_cursor. Post ids only go up, so this is the most stable order for syncing.',
      'To jump to old posts without paging, use page=b<post_id> (e.g. page=b100000), or filter by upload date with created_before / created_after.',
      'Tag filtering uses intersection — all specified tags must be present on the image.',
      'sort=random returns a fresh random sample on every request, so page has no effect.',
      'For broad listings (no user_id or size filters) and for every q search, total and pages are estimates.',
      'Unknown sort values fall back to newest.',
      'Results exclude deleted and unlisted images automatically.',
    ],
  },
  {
    id: 'get-image', method: 'GET', path: '/api/v1/images/:id', title: 'Get Image Details',
    description: 'Fetch complete metadata for a single image by its id.',
    longDescription: 'Returns full image data including all tags, engagement statistics (upvotes, downvotes, favorites, views, score, comment count), uploader info, source URL, and timestamps. Automatically increments the view counter.',
    auth: true, permission: 'images:read',
    params: [
      { name: 'id', type: 'integer', required: true, description: 'The image\'s id field from other responses (also returned as dbid). Not post_id: for that, use GET /api/v1/images?after_id=<post_id - 1>&sort=id&limit=1.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "id": "6172269",
    "dbid": "6172269",
    "post_id": 3086270,
    "url": "https://cdn.serika.art/uploads/image.jpg",
    "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
    "original_filename": "sunset_photo.jpg",
    "width": 1920, "height": 1080,
    "file_size": 333250,
    "content_type": "image/jpeg",
    "rating": "safe",
    "is_ai_generated": false,
    "source": "https://example.com/original",
    "description": "A beautiful sunset over the mountains",
    "tags": [
      { "name": "landscape", "type": "general" },
      { "name": "artist_name", "type": "artist" }
    ],
    "stats": {
      "upvotes": 42, "downvotes": 2, "favorites": 15,
      "views": 1337, "score": 40, "comments": 5
    },
    "user": { "id": "abc123", "username": "artist" },
    "created_at": "2026-01-15T12:00:00.000Z",
    "updated_at": "2026-01-16T08:30:00.000Z"
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/images/6172269"`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: id is not a number' },
      { code: 404, meaning: 'NOT_FOUND: no image with that id' },
    ],
    notes: [
      'Each GET request increments the view counter (non-blocking).',
      'id is the image\'s id (dbid), not the post_id shown in site URLs.',
      'Deleted posts return 404, and so do unlisted posts unless the key belongs to their uploader.',
    ],
  },
  {
    id: 'delete-image', method: 'DELETE', path: '/api/v1/images/:id', title: 'Delete Image',
    description: 'Permanently delete an image and all associated data.',
    longDescription: 'Deletes the image record along with all votes, favorites, comments, and tag associations in a single atomic transaction. Tag counts are decremented accordingly. Only the uploader or an admin can delete; posts without an uploader (anonymous) need an admin.',
    auth: true, permission: 'images:delete',
    params: [{ name: 'id', type: 'integer', required: true, description: 'The id (dbid) of the image to delete. The image\'s id field from other responses (also returned as dbid). Not post_id: for that, use GET /api/v1/images?after_id=<post_id - 1>&sort=id&limit=1.' }],
    responseExample: `{ "success": true, "data": { "deleted": true, "id": "6172269" }, "meta": { "timestamp": "2026-12-04T12:00:00.000Z" } }`,
    curlExample: `curl -X DELETE -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/images/6172269"`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: id is not a number' },
      { code: 403, meaning: 'FORBIDDEN: you do not own this image and are not an admin' },
      { code: 404, meaning: 'NOT_FOUND: no image with that id' },
    ],
    notes: ['Double-check you are sending the id (dbid), not the post_id: they are different numbers and point at different posts.'],
  },
  {
    id: 'similar-images', method: 'GET', path: '/api/v1/images/:id/similar', title: 'Similar Images',
    description: 'Find images visually related to a source image based on shared tags.',
    longDescription: 'Takes the source image\'s 10 most specific tags (tags on more than 500,000 posts are skipped), gathers the newest posts carrying each, and ranks them by how many of those tags they share, then by upvotes. Only returns images with the same rating as the source. Each result includes its shared_tags count and up to 10 tags.',
    auth: true, permission: 'images:read',
    params: [
      { name: 'id', type: 'integer', required: true, description: 'The source image\'s id field from other responses (also returned as dbid). Not post_id: for that, use GET /api/v1/images?after_id=<post_id - 1>&sort=id&limit=1.' },
      { name: 'limit', type: 'integer', default: '10', description: 'Number of similar images to return. Min: 1, Max: 50.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "source_id": "6172269",
    "similar": [
      {
        "id": "6172100",
        "dbid": "6172100",
        "post_id": 3086100,
        "sequential_id": 3086100,
        "url": "https://cdn.serika.art/uploads/similar.jpg",
        "thumbnail_url": "https://cdn.serika.art/thumbnails/thumb-similar.jpg",
        "width": 1440, "height": 900,
        "rating": "safe",
        "is_ai_generated": false,
        "shared_tags": 5,
        "tags": [{ "name": "landscape", "type": "general" }],
        "stats": { "upvotes": 15, "downvotes": 0, "favorites": 8, "views": 420 }
      }
    ],
    "count": 10
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/images/6172269/similar?limit=10"`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: id is not a number' },
      { code: 404, meaning: 'NOT_FOUND: no image with that id' },
    ],
    notes: [
      'Only returns images with the same rating as the source image.',
      'Results are ranked by shared_tags DESC, then upvotes DESC.',
      'Deleted and unlisted images are automatically excluded.',
      'Results are cached for an hour per image and limit.',
    ],
  },
  {
    id: 'random', method: 'GET', path: '/api/v1/random', title: 'Random Images',
    description: 'Fetch random images with optional tag, rating, dimension, and AI filters.',
    longDescription: 'Returns one or more random public images. Supports include/exclude tag filtering, rating restrictions, dimension constraints, and AI content filtering. When count=1, data is a single object; otherwise an array.',
    auth: true, permission: 'random:read',
    params: [
      { name: 'count', type: 'integer', default: '1', description: 'Number of random images. Min: 1, Max: 50.' },
      { name: 'ratings', type: 'string', default: 'safe', description: 'Comma-separated ratings to include.' },
      { name: 'tags', type: 'string', description: 'Required tags (comma-separated). All must match.' },
      { name: 'exclude_tags', type: 'string', description: 'Tags to exclude (comma-separated).' },
      { name: 'min_width', type: 'integer', description: 'Minimum width in pixels.' },
      { name: 'min_height', type: 'integer', description: 'Minimum height in pixels.' },
      { name: 'max_width', type: 'integer', description: 'Maximum width in pixels.' },
      { name: 'max_height', type: 'integer', description: 'Maximum height in pixels.' },
      { name: 'ai', type: 'boolean', description: 'true = AI-generated only.' },
      { name: 'no_ai', type: 'boolean', description: 'true = exclude AI-generated images.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "id": "5000001",
    "dbid": "5000001",
    "post_id": 2500000,
    "url": "https://cdn.serika.art/uploads/random.jpg",
    "thumbnail_url": "https://cdn.serika.art/thumbnails/random.jpg",
    "width": 2560, "height": 1440,
    "file_size": 1830211,
    "content_type": "image/jpeg",
    "rating": "safe",
    "is_ai_generated": false,
    "source": null,
    "description": null,
    "tags": [{ "name": "nature", "type": "general" }],
    "stats": { "upvotes": 10, "downvotes": 0, "favorites": 3, "views": 200 },
    "user": { "id": "xyz", "username": "photographer" },
    "created_at": "2026-03-10T14:00:00.000Z"
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "count": 1, "requested": 1 }
}`,
    errorCodes: [
      { code: 404, meaning: 'TAG_NOT_FOUND: one of the tags does not exist' },
    ],
    notes: [
      'If nothing matches, data is an empty array (even with count=1) and meta.message explains why.',
      'Unknown exclude_tags are ignored.',
    ],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/random?count=5&tags=nature&no_ai=true"`,
  },
  {
    id: 'random-image', method: 'GET', path: '/api/v1/random/:width/:height/image.png', title: 'Random Image Stream',
    description: 'Returns a random image file directly, resized to the given dimensions. No API key required.',
    longDescription: 'Streams the actual image binary — perfect for <img> tags, Discord embeds, and wallpaper apps. Supports format conversion (PNG/JPEG/WebP), quality control, blur/grayscale effects, and aspect ratio matching. Response headers include image metadata.',
    auth: false,
    params: [
      { name: 'width', type: 'integer', required: true, description: 'Output width (16–8000).' },
      { name: 'height', type: 'integer', required: true, description: 'Output height (16–8000).' },
      { name: 'fit', type: 'string', default: 'cover', description: 'Resize mode: cover, contain, fill, inside, outside.' },
      { name: 'format', type: 'string', default: 'png', description: 'Output format: png, jpeg (or jpg), webp.' },
      { name: 'quality', type: 'integer', default: '85', description: 'Output quality (1–100). Only applies to jpeg/webp.' },
      { name: 'tags', type: 'string', description: 'Comma-separated tags; all must match. An unknown tag returns the placeholder image.' },
      { name: 'exclude_tags', type: 'string', description: 'Comma-separated tags to leave out.' },
      { name: 'ratings', type: 'string', default: 'safe', description: 'Comma-separated ratings to pick from.' },
      { name: 'ai', type: 'boolean', description: 'true = AI-generated images only.' },
      { name: 'no_ai', type: 'boolean', description: 'true = leave out AI-generated images.' },
      { name: 'match_size', type: 'boolean', default: 'false', description: 'Only pick images whose aspect ratio is close to width:height.' },
      { name: 'aspect_tolerance', type: 'number', default: '0.2', description: 'How far the aspect ratio may be off with match_size=true.' },
      { name: 'blur', type: 'boolean', description: 'Apply Gaussian blur.' },
      { name: 'grayscale', type: 'boolean', description: 'Convert to grayscale.' },
    ],
    headers: [
      { name: 'X-Image-Id', type: 'string', description: 'id (dbid) of the selected image.' },
      { name: 'X-DBID', type: 'string', description: 'Same as X-Image-Id.' },
      { name: 'X-Post-Id', type: 'string', description: 'Sequential ID of the selected image.' },
      { name: 'X-Original-Width', type: 'string', description: 'Original width before resize.' },
      { name: 'X-Original-Height', type: 'string', description: 'Original height before resize.' },
      { name: 'X-Rating', type: 'string', description: 'Content rating of the image.' },
    ],
    responseExample: `Binary image data (Content-Type: image/png)

Response headers:
  X-Image-Id: 6172269
  X-Post-Id: 3086270
  X-Original-Width: 1920
  X-Original-Height: 1080
  X-Rating: safe`,
    curlExample: `# Use directly in HTML:
<img src="https://serika.art/api/v1/random/400/400/image.png" />

# With filters:
<img src="https://serika.art/api/v1/random/1920/1080/image.png?format=webp&tags=nature&fit=cover" />`,
    notes: [
      'Responses are cached for about a minute (Cache-Control: max-age=60), so the same URL keeps returning the same picture briefly. Add a throwaway query parameter for a new one each time.',
      'Each image served counts as a view on its post.',
      'When nothing matches you get a grey placeholder PNG with status 200; invalid dimensions return a plain-text 400.',
    ],
  },
  {
    id: 'list-tags', method: 'GET', path: '/api/v1/tags', title: 'List Tags',
    description: 'Retrieve a paginated, searchable list of all tags on the platform.',
    auth: true, permission: 'tags:read',
    params: [
      { name: 'page', type: 'integer', default: '1', description: 'Page number.' },
      { name: 'limit', type: 'integer', default: '100', description: 'Results per page. Max: 500.' },
      { name: 'q', type: 'string', description: 'Search query (case-insensitive substring match).' },
      { name: 'type', type: 'string', description: 'Filter by type: general, artist, character, copyright, meta.' },
      { name: 'sort', type: 'string', default: 'count', description: 'Sort: count, name, newest, oldest.' },
      { name: 'min_count', type: 'integer', default: '0', description: 'Minimum usage count.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    { "id": "1", "name": "landscape", "type": "general", "count": 45231, "created_at": "2025-01-01T00:00:00Z" },
    { "id": "2", "name": "portrait", "type": "general", "count": 38100, "created_at": "2025-01-01T00:00:00Z" }
  ],
  "meta": {
    "timestamp": "2026-12-04T12:00:00.000Z",
    "pagination": { "page": 1, "limit": 100, "total": 511429, "pages": 5115, "has_next": true, "has_prev": false }
  }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/tags?q=land&type=general&sort=count&limit=50"`,
  },
  {
    id: 'list-users', method: 'GET', path: '/api/v1/users', title: 'List Users',
    description: 'Browse the public user directory, with search and sorting.',
    longDescription: 'Returns registered members with their number of public uploads. System accounts (the shared "Anonymous" uploader and auto-generated placeholder accounts) are not listed. Results are cached for up to a minute.',
    auth: false,
    params: [
      { name: 'page', type: 'integer', default: '1', description: 'Page number.' },
      { name: 'limit', type: 'integer', default: '50', description: 'Results per page. Min: 1, Max: 100.' },
      { name: 'sort', type: 'string', default: 'newest', description: 'newest, oldest, alphabetical, alphabetical-reverse, uploads, uploads-asc.' },
      { name: 'q', type: 'string', description: 'Case-insensitive username search.' },
      { name: 'contributors', type: 'boolean', default: 'false', description: 'Only people with at least one public upload.' },
    ],
    responseExample: `{
  "success": true,
  "users": [
    { "_id": "abc123", "id": "abc123", "username": "artist", "avatarUrl": "https://…", "rank": "user", "createdAt": "2025-01-01T00:00:00.000Z", "uploadCount": 108 }
  ],
  "pagination": { "page": 1, "limit": 50, "total": 312, "pages": 7 }
}`,
    curlExample: `curl "https://serika.art/api/v1/users?sort=uploads&contributors=true"`,
    notes: [
      'Unlike most endpoints, users and pagination are top-level fields here, not inside data.',
      'A page past the end returns the last page.',
    ],
  },
  {
    id: 'get-user', method: 'GET', path: '/api/v1/users/:identifier', title: 'Get User Profile',
    description: 'Fetch a user\'s public profile and statistics by ID or username.',
    longDescription: 'stats cover the user\'s public posts (not deleted or unlisted) and are refreshed every 10 minutes.',
    auth: true, permission: 'users:read',
    params: [
      { name: 'identifier', type: 'string', required: true, description: 'User ID or username (case-insensitive).' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "id": "abc123",
    "username": "artist",
    "avatar_url": "https://cdn.serika.art/avatars/user.jpg",
    "rank": "user",
    "stats": { "images": 42, "total_upvotes": 1337, "total_views": 50000 },
    "created_at": "2025-01-01T00:00:00.000Z"
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/users/artist"`,
    errorCodes: [{ code: 404, meaning: 'NOT_FOUND: no user with that id or username' }],
  },
  {
    id: 'upload', method: 'POST', path: '/api/v1/upload', title: 'Upload Image',
    description: 'Upload a new image to the platform. Requires moderator rank or above.',
    longDescription: 'Accepts multipart/form-data with the image file, tags, and metadata. The server automatically generates a thumbnail, extracts dimensions, uploads to CDN storage, creates tag records (or reuses existing ones), and assigns a sequential post ID.',
    auth: true, permission: 'upload',
    body: [
      { name: 'file', type: 'File', required: true, description: 'Image file. Supported: JPEG, PNG, GIF, WebP, AVIF. Max: 100MB.' },
      { name: 'tags', type: 'string', description: 'JSON array of tag objects or names, or a comma-separated string. Min 5, Max 100 tags. Required unless auto_tag=true (predicted tags count towards the 5).' },
      { name: 'rating', type: 'string', required: true, description: 'Content rating: safe, sensitive, questionable, or explicit (sensitive = suggestive, not explicit). With auto_tag=true it may be omitted and the predicted rating is used.' },
      { name: 'auto_tag', type: 'boolean', default: 'false', description: 'Run the autotagger and add its confident tag predictions to the ones you send (see POST /api/v1/autotag).' },
      { name: 'is_ai_generated', type: 'boolean', default: 'false', description: 'Whether the image is AI-generated.' },
      { name: 'source', type: 'string', description: 'Original source URL.' },
      { name: 'description', type: 'string', description: 'Image description.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "id": "6172270",
    "dbid": "6172270",
    "post_id": 3086271,
    "url": "https://cdn.serika.art/uploads/image.png",
    "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
    "width": 1920, "height": 1080,
    "file_size": 2048000,
    "content_type": "image/png",
    "rating": "safe",
    "is_ai_generated": false,
    "tags": [{ "name": "nature", "type": "general" }],
    "created_at": "2026-05-28T12:00:00.000Z"
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "message": "Image uploaded successfully" }
}`,
    errorCodes: [
      { code: 400, meaning: 'MISSING_FILE, INVALID_FILE_TYPE, FILE_TOO_LARGE or INVALID_IMAGE: no usable image' },
      { code: 400, meaning: 'MISSING_TAGS, TOO_MANY_TAGS or NOT_ENOUGH_TAGS: fewer than 5 or more than 100 tags' },
      { code: 400, meaning: 'INVALID_RATING: not safe, sensitive, questionable or explicit' },
      { code: 403, meaning: 'FORBIDDEN: the key has no upload scope' },
      { code: 502, meaning: 'STORAGE_REFUSED: the file could not be stored, try again' },
      { code: 503, meaning: 'AUTOTAGGER_UNAVAILABLE: auto_tag=true while the tagger is offline' },
    ],
    curlExample: `curl -X POST "https://serika.art/api/v1/upload" \\
  -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  -F "file=@photo.png" \\
  -F 'tags=[{"name":"nature","type":"general"},{"name":"sunset","type":"general"}]' \\
  -F "rating=safe" \\
  -F "is_ai_generated=false"`,
    notes: [
      'Tags can be a JSON array: [{"name":"tag","type":"general"}] or comma-separated: "tag1, tag2".',
      'Valid tag types: general, artist, character, copyright, meta. A type only applies when the tag is new; comma-separated tags are lowercased.',
      'With auto_tag=true and no rating, the predicted rating is used (safe if the tagger gives none).',
      'A 320×320 JPEG thumbnail is automatically generated.',
      'With auto_tag=true and the autotagger offline, the upload fails with 503 AUTOTAGGER_UNAVAILABLE unless you also sent tags and a rating.',
      'Uploads with fewer than 5 distinct tags are refused with 400 NOT_ENOUGH_TAGS. See https://serika.art/guidelines/tagging.',
      'If the file carries AI provenance (C2PA / IPTC "trained algorithmic media" from OpenAI, Google, Adobe Firefly, Microsoft, Midjourney, or Stable Diffusion / ComfyUI / NovelAI metadata), is_ai_generated is forced to true and the response includes ai_provenance.',
      'Every new post is run through the autotagger after upload; confident tags it predicts are added (yours are never removed).',
    ],
  },
  {
    id: 'image-autotag', method: 'POST', path: '/api/v1/images/:id/autotag', title: 'Autotag a Post',
    description: 'Predict tags for an existing post, and optionally add the confident ones it is missing.',
    longDescription: 'Runs the post through the autotagger and returns every prediction plus missing_tags: the confident predictions the post does not have yet. With apply=true those are added to the post (tags are only ever added, never removed); that needs the images:write permission, and the key owner must be the uploader or a moderator.',
    auth: true, permission: 'images:read (images:write with apply=true)',
    params: [
      { name: 'id', type: 'integer', required: true, description: 'The post_id (unlike GET /images/:id, which takes the image id).' },
      { name: 'apply', type: 'boolean', default: 'false', description: 'Add the missing confident tags to the post. Also accepted as JSON body {"apply": true}.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "post_id": 3086270,
    "tags": [{ "name": "1girl", "type": "general", "score": 0.993, "recommended": true, "isNew": false }],
    "rating": { "value": "safe", "score": 0.97 },
    "missing_tags": ["dragon_horns", "balloon"],
    "applied": true,
    "added_tags": ["dragon_horns", "balloon"]
  },
  "meta": { "timestamp": "2026-10-21T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: id is not a number' },
      { code: 403, meaning: 'apply=true by someone other than the uploader or a moderator' },
      { code: 404, meaning: 'Post not found, deleted or unlisted' },
      { code: 502, meaning: 'FETCH_FAILED: the post\'s image could not be downloaded' },
      { code: 422, meaning: 'The image could not be read' },
      { code: 503, meaning: 'Autotagger is offline' },
    ],
    curlExample: `curl -X POST "https://serika.art/api/v1/images/3086270/autotag?apply=true" \\
  -H "Authorization: Bearer sk_serika_YOUR_KEY"`,
  },
  {
    id: 'autotag', method: 'POST', path: '/api/v1/autotag', title: 'Predict Tags',
    description: 'Predict Danbooru-style tags and a content rating for an image.',
    longDescription: 'Runs the image through the Serika autotagger (a WD v3 tagger model, compatible with the Danbooru autotagger API). Every prediction comes with a confidence score; "recommended" marks the ones confident enough to apply automatically (general ≥ 0.35, character ≥ 0.75). Tag names and types are matched against existing Serika tags, and isNew marks predictions that do not exist on Serika yet. ratingScores gives the confidence for every rating, and suggestive how likely the image is suggestive.',
    auth: true, permission: 'images:read',
    body: [
      { name: 'file', type: 'File', description: 'Image file (multipart/form-data). Max: 50MB.' },
      { name: 'post_id', type: 'integer', description: 'Alternatively, a JSON body {"post_id": 123} to tag an existing public post.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "tags": [
      { "name": "1girl", "type": "general", "score": 0.996, "recommended": true, "isNew": false },
      { "name": "hatsune_miku", "type": "character", "score": 0.981, "recommended": true, "isNew": false },
      { "name": "twintails", "type": "general", "score": 0.93, "recommended": true, "isNew": false },
      { "name": "headset", "type": "general", "score": 0.27, "recommended": false, "isNew": false }
    ],
    "rating": { "value": "safe", "score": 0.91 },
    "ratingScores": { "safe": 0.91, "sensitive": 0.07, "questionable": 0.01, "explicit": 0.01 },
    "suggestive": 0.04
  },
  "meta": { "timestamp": "2026-10-20T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 400, meaning: 'MISSING_FILE: neither a file nor a post_id' },
      { code: 400, meaning: 'FILE_TOO_LARGE: over 50MB' },
      { code: 400, meaning: 'INVALID_IMAGE: the image could not be read' },
      { code: 404, meaning: 'post_id not found' },
      { code: 502, meaning: 'FETCH_FAILED: the post\'s image could not be downloaded' },
      { code: 503, meaning: 'Autotagger is offline' },
    ],
    curlExample: `curl -X POST "https://serika.art/api/v1/autotag" \\
  -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  -F "file=@image.jpg"`,
    notes: [
      'Predictions scoring below 0.2 are not returned. rating, ratingScores and suggestive can be null when the tagger gives none.',
      'Ratings map Danbooru general → safe, sensitive → sensitive, questionable → questionable, explicit → explicit.',
    ],
  },
  {
    id: 'stats', method: 'GET', path: '/api/v1/stats', title: 'Platform Statistics',
    description: 'Get global platform statistics. No authentication required.',
    auth: false,
    responseExample: `{
  "success": true,
  "data": {
    "totals": { "images": 3086271, "tags": 511429, "users": 1016 },
    "images_by_rating": { "safe": 2100000, "sensitive": 120000, "questionable": 580000, "explicit": 286271 },
    "images_by_type": { "ai_generated": 450000, "non_ai": 2636271 },
    "activity": { "uploads_last_24h": 150 }
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    curlExample: `curl "https://serika.art/api/v1/stats"`,
    notes: ['Recomputed every 10 minutes and cacheable for 5, so numbers lag slightly.'],
  },
  {
    id: 'batch-images', method: 'POST', path: '/api/v1/batch/images', title: 'Get Images in Bulk',
    description: 'Fetch up to 100 images by id in one request.',
    longDescription: 'Send a JSON body with an array of image ids. Returns the matching images with their tags, stats and uploader, in the order you asked for them. Ids that match nothing are skipped, so compare found with requested. Ids are the image id field (dbid), not post_id.',
    auth: true, permission: 'images:read',
    body: [
      { name: 'ids', type: 'array', required: true, description: 'Image ids (the id field, not post_id). 1–100 entries. Numeric strings are accepted; entries that are not numbers are ignored.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "images": [
      {
        "id": "6172269",
        "dbid": "6172269",
        "post_id": 3086270,
        "sequential_id": 3086270,
        "url": "https://cdn.serika.art/uploads/image.jpg",
        "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
        "width": 1920, "height": 1080,
        "file_size": 333250,
        "content_type": "image/jpeg",
        "rating": "safe",
        "is_ai_generated": false,
        "source": "https://www.pixiv.net/artworks/123",
        "description": "",
        "tags": [{ "name": "landscape", "type": "general" }],
        "stats": { "upvotes": 42, "downvotes": 2, "favorites": 15, "views": 1337 },
        "user": { "id": "abc123", "username": "artist" },
        "created_at": "2026-01-15T12:00:00.000Z"
      }
    ],
    "found": 1,
    "requested": 2
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_REQUEST: ids is missing, empty or not an array' },
      { code: 400, meaning: 'TOO_MANY_IDS: more than 100 ids' },
      { code: 400, meaning: 'INVALID_IDS: none of the ids is a number' },
    ],
    notes: [
      'requested counts every entry you sent, including invalid ones.',
      'Deleted posts are skipped, and so are unlisted posts unless the key belongs to their uploader.',
      'user is null for posts without an uploader account.',
    ],
    curlExample: `curl -X POST "https://serika.art/api/v1/batch/images" \\
  -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"ids":[6172269,6172100]}'`,
  },
  {
    id: 'search', method: 'GET', path: '/api/v1/search', title: 'Search',
    description: 'Search images, tags and users with a single query.',
    longDescription: 'Case-insensitive substring search. An image matches when one of its tags, its description or its uploader\'s username contains q (tag matching uses the first 100 tags whose name contains q). Images are ordered by upvotes, tags by usage count, and users match on username. Deleted and unlisted images are excluded.',
    auth: true, permission: 'images:read',
    params: [
      { name: 'q', type: 'string', required: true, description: 'Search text, at least 2 characters.' },
      { name: 'type', type: 'string', default: 'all', description: 'What to search: all, images, tags, users.' },
      { name: 'limit', type: 'integer', default: '10', description: 'Results per section. Min: 1, Max: 50.' },
      { name: 'ratings', type: 'string', default: 'safe', description: 'Comma-separated ratings for image results: safe, sensitive, questionable, explicit.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "images": [
      {
        "id": "6172269",
        "dbid": "6172269",
        "post_id": 3086270,
        "url": "https://cdn.serika.art/uploads/image.jpg",
        "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
        "width": 1920, "height": 1080,
        "rating": "safe",
        "tags": ["landscape", "sunset", "mountain", "sky", "scenery"],
        "stats": { "upvotes": 42, "views": 1337 }
      }
    ],
    "tags": [
      { "id": "1", "name": "landscape", "type": "general", "count": 45231 }
    ],
    "users": [
      { "id": "abc123", "username": "landscaper", "avatar_url": null, "rank": "user" }
    ]
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "query": "landscape", "type": "all" }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_QUERY: q is missing or shorter than 2 characters' },
    ],
    notes: [
      'data only has the sections type asks for; an unknown type returns an empty data object.',
      'Image tags here are plain names, at most 5 per image.',
      'ratings only filters images.',
      'Identical searches are cached for two minutes.',
    ],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/search?q=landscape&type=all&limit=10"`,
  },
  {
    id: 'trending', method: 'GET', path: '/api/v1/trending', title: 'Trending',
    description: 'Top posts from the last day, week or month, plus the tags most common among them.',
    longDescription: 'Ranks public posts created within the period by trend_score = upvotes × 3 + favorites × 5 + views × 0.1. tags lists up to 20 tags that appear most often across the returned posts (trending_count), with each tag\'s overall usage (total_count).',
    auth: true, permission: 'images:read',
    params: [
      { name: 'period', type: 'string', default: 'day', description: 'Rolling window: day (24 hours), week (7 days) or month (30 days).' },
      { name: 'limit', type: 'integer', default: '20', description: 'Number of posts. Min: 1, Max: 50.' },
      { name: 'ratings', type: 'string', default: 'safe', description: 'Comma-separated ratings: safe, sensitive, questionable, explicit. Invalid values are ignored.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "period": "week",
    "images": [
      {
        "id": "6172269",
        "dbid": "6172269",
        "post_id": 3086270,
        "sequential_id": 3086270,
        "url": "https://cdn.serika.art/uploads/image.jpg",
        "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
        "width": 1920, "height": 1080,
        "rating": "safe",
        "is_ai_generated": false,
        "trend_score": 335,
        "tags": ["landscape", "sunset", "mountain", "sky", "scenery"],
        "stats": { "upvotes": 42, "favorites": 15, "views": 1337 },
        "uploaded_at": "2026-12-01T12:00:00.000Z"
      }
    ],
    "tags": [
      { "id": "1", "name": "landscape", "type": "general", "trending_count": 7, "total_count": 45231 }
    ]
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    notes: [
      'Periods are rolling windows ending now, not calendar days, weeks or months.',
      'Unknown period values are treated as day.',
      'Image tags are plain names, at most 5 per post.',
      'Rankings are cached for a minute.',
    ],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/trending?period=week&limit=20"`,
  },
  {
    id: 'get-tag', method: 'GET', path: '/api/v1/tags/:name', title: 'Get Tag',
    description: 'Fetch one tag with its post count and a few sample images.',
    longDescription: 'Looks the tag up by exact name, lowercased and trimmed (use underscores, e.g. long_hair). count is the tag\'s post counter, the same number GET /api/v1/tags returns. sample_images holds up to 5 of the most-upvoted safe-rated public posts with the tag, refreshed every 30 minutes.',
    auth: true, permission: 'tags:read',
    params: [
      { name: 'name', type: 'string', required: true, description: 'Tag name, URL-encoded. Case-insensitive; spaces are not converted to underscores.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "id": "1",
    "name": "landscape",
    "type": "general",
    "count": 45231,
    "created_at": "2025-01-01T00:00:00.000Z",
    "sample_images": [
      { "id": "6172269", "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg", "rating": "safe" }
    ]
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 404, meaning: 'NOT_FOUND: no tag with that name' },
    ],
    notes: [
      'sample_images[].id is the image id (dbid), not post_id.',
    ],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/tags/landscape"`,
  },
  {
    id: 'get-post', method: 'GET', path: '/api/v1/posts/:post_id', title: 'Get Post',
    description: 'Fetch a post by the number in its URL (serika.art/image/<post_id>).',
    longDescription: 'Same response as GET /api/v1/images/:id, but keyed by post_id, so you never need the internal id. Deleted posts return 404, and so do unlisted posts unless the key belongs to their uploader. Each request counts a view.',
    auth: true, permission: 'images:read',
    params: [{ name: 'post_id', type: 'integer', required: true, description: 'The post number from the site URL.' }],
    responseExample: `{
  "success": true,
  "data": {
    "id": "6172269",
    "dbid": "6172269",
    "post_id": 3086270,
    "url": "https://cdn.serika.art/uploads/image.jpg",
    "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
    "width": 1920, "height": 1080,
    "rating": "safe",
    "is_ai_generated": false,
    "source": "https://www.pixiv.net/artworks/123",
    "tags": [{ "name": "landscape", "type": "general" }],
    "stats": { "upvotes": 42, "downvotes": 2, "favorites": 15, "views": 1337, "score": 40, "comments": 5 },
    "user": { "id": "abc123", "username": "artist" },
    "created_at": "2026-01-15T12:00:00.000Z",
    "updated_at": "2026-01-16T08:30:00.000Z"
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: post_id is not a positive number' },
      { code: 404, meaning: 'NOT_FOUND: no visible post with that post_id' },
    ],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/posts/3086270"`,
  },
  {
    id: 'post-comments', method: 'GET', path: '/api/v1/posts/:post_id/comments', title: 'Post Comments',
    description: "A post's comments, oldest or newest first.",
    longDescription: 'Cursor-paged by comment id: pass the previous response\'s next_cursor as cursor. parent_id is set on replies. as_artist is the artist tag name when the comment was posted as a verified artist, otherwise false.',
    auth: true, permission: 'comments:read',
    params: [
      { name: 'post_id', type: 'integer', required: true, description: 'The post number from the site URL.' },
      { name: 'order', type: 'string', default: 'oldest', description: 'oldest or newest.' },
      { name: 'limit', type: 'integer', default: '50', description: 'Comments per page. Min: 1, Max: 100.' },
      { name: 'cursor', type: 'integer', description: 'next_cursor from the previous page.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": 812,
      "post_id": 3086270,
      "parent_id": null,
      "body": "The lighting on this is unreal",
      "user": { "id": "abc123", "username": "artist", "avatar_url": null, "rank": "user" },
      "as_artist": false,
      "created_at": "2026-11-02T18:04:11.000Z",
      "updated_at": "2026-11-02T18:04:11.000Z"
    }
  ],
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "pagination": { "limit": 50, "order": "oldest", "next_cursor": null } }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: post_id is not a positive number' },
      { code: 404, meaning: 'NOT_FOUND: no visible post with that post_id' },
    ],
    notes: ['Counts against the comments rate limit.'],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/posts/3086270/comments?order=newest&limit=20"`,
  },
  {
    id: 'favorite-post', method: 'POST', path: '/api/v1/posts/:post_id/favorite', title: 'Favorite a Post',
    description: 'Add the post to the key owner\'s favorites. Send DELETE to the same path to remove it.',
    longDescription: 'Both are idempotent: favoriting twice keeps one favorite, and removing one that isn\'t there changes nothing. The post\'s favorites counter only moves when something actually changes. Returns the new total.',
    auth: true, permission: 'favorites:write',
    params: [{ name: 'post_id', type: 'integer', required: true, description: 'The post number from the site URL.' }],
    responseExample: `{
  "success": true,
  "data": { "post_id": 3086270, "favorited": true, "favorites": 16 },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: post_id is not a positive number' },
      { code: 404, meaning: 'NOT_FOUND: no visible post with that post_id' },
    ],
    notes: ['DELETE /api/v1/posts/:post_id/favorite removes it and returns "favorited": false.', 'Counts against the votes, favorites and edits rate limit.'],
    curlExample: `curl -X POST -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/posts/3086270/favorite"`,
  },
  {
    id: 'vote-post', method: 'POST', path: '/api/v1/posts/:post_id/vote', title: 'Vote on a Post',
    description: 'Upvote, downvote, or clear the key owner\'s vote.',
    longDescription: 'Send {"score": 1} to upvote, -1 to downvote and 0 to remove your vote. Sending the score you already have changes nothing (unlike the site\'s buttons, it never toggles). Returns your vote and the post\'s new totals.',
    auth: true, permission: 'votes:write',
    params: [{ name: 'post_id', type: 'integer', required: true, description: 'The post number from the site URL.' }],
    body: [{ name: 'score', type: 'integer', required: true, description: '1, -1 or 0.' }],
    responseExample: `{
  "success": true,
  "data": { "post_id": 3086270, "score": 1, "upvotes": 43, "downvotes": 2 },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [
      { code: 400, meaning: 'INVALID_ID: post_id is not a positive number' },
      { code: 400, meaning: 'INVALID_REQUEST: body is not JSON or score is not 1, -1 or 0' },
      { code: 404, meaning: 'NOT_FOUND: no visible post with that post_id' },
    ],
    notes: ['Counts against the votes, favorites and edits rate limit.'],
    curlExample: `curl -X POST "https://serika.art/api/v1/posts/3086270/vote" \\
  -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"score":1}'`,
  },
  {
    id: 'list-comments', method: 'GET', path: '/api/v1/comments', title: 'Recent Comments',
    description: 'The latest comments across the site, newest first.',
    longDescription: 'Only comments on posts you can see. Each comment carries its post_id and the post\'s thumbnail. Cursor-paged by comment id.',
    auth: true, permission: 'comments:read',
    params: [
      { name: 'limit', type: 'integer', default: '20', description: 'Comments per page. Min: 1, Max: 100.' },
      { name: 'cursor', type: 'integer', description: 'next_cursor from the previous page.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": 812,
      "post_id": 3086270,
      "post_thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
      "parent_id": null,
      "body": "The lighting on this is unreal",
      "user": { "id": "abc123", "username": "artist", "avatar_url": null, "rank": "user" },
      "as_artist": false,
      "created_at": "2026-11-02T18:04:11.000Z",
      "updated_at": "2026-11-02T18:04:11.000Z"
    }
  ],
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "pagination": { "limit": 20, "next_cursor": 793 } }
}`,
    notes: ['Counts against the comments rate limit.'],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/comments?limit=20"`,
  },
  {
    id: 'user-uploads', method: 'GET', path: '/api/v1/users/:identifier/uploads', title: 'User Uploads',
    description: "Someone's public posts, newest first.",
    longDescription: 'Look the user up by id or username. Cursor-paged: pass next_cursor (a post_id) as cursor. Stays fast at any depth, even for accounts with millions of posts.',
    auth: true, permission: 'users:read',
    params: [
      { name: 'identifier', type: 'string', required: true, description: 'User id or username (case-insensitive).' },
      { name: 'limit', type: 'integer', default: '20', description: 'Posts per page. Min: 1, Max: 100.' },
      { name: 'cursor', type: 'integer', description: 'next_cursor from the previous page.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "6172269", "dbid": "6172269", "post_id": 3086270,
      "url": "https://cdn.serika.art/uploads/image.jpg",
      "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
      "width": 1920, "height": 1080, "rating": "safe", "is_ai_generated": false,
      "tags": [{ "name": "landscape", "type": "general" }],
      "stats": { "upvotes": 42, "downvotes": 2, "favorites": 15, "views": 1337 },
      "created_at": "2026-01-15T12:00:00.000Z"
    }
  ],
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "user": { "id": "abc123", "username": "artist" }, "pagination": { "limit": 20, "next_cursor": 3086270 } }
}`,
    errorCodes: [{ code: 404, meaning: 'NOT_FOUND: no user with that id or username' }],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/users/artist/uploads?limit=50"`,
  },
  {
    id: 'tag-autocomplete', method: 'GET', path: '/api/v1/tags/autocomplete', title: 'Tag Autocomplete',
    description: 'Tag suggestions as someone types.',
    longDescription: 'Tags whose names start with q come first, most used first, followed by tags that contain q. Spaces become underscores, so "hatsune m" finds hatsune_miku. Results are cached for 10 minutes.',
    auth: true, permission: 'tags:read',
    params: [
      { name: 'q', type: 'string', required: true, description: 'What has been typed so far.' },
      { name: 'limit', type: 'integer', default: '10', description: 'Suggestions to return. Min: 1, Max: 20.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    { "name": "hatsune_miku", "type": "character", "count": 98213 },
    { "name": "hatsune_miku_(append)", "type": "character", "count": 1204 }
  ],
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "query": "hatsune_m" }
}`,
    errorCodes: [{ code: 400, meaning: 'INVALID_QUERY: q is missing or too long' }],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/tags/autocomplete?q=hatsune"`,
  },
  {
    id: 'related-tags', method: 'GET', path: '/api/v1/tags/:name/related', title: 'Related Tags',
    description: 'Tags that most often appear together with a tag.',
    longDescription: 'Measured on the tag\'s newest 1,000 public posts: together is how many of those posts also carry the related tag, frequency is that as a share (0–1) of sample_size. Cached for an hour.',
    auth: true, permission: 'tags:read',
    params: [
      { name: 'name', type: 'string', required: true, description: 'Tag name, e.g. cat_ears.' },
      { name: 'limit', type: 'integer', default: '25', description: 'Related tags to return. Min: 1, Max: 100.' },
    ],
    responseExample: `{
  "success": true,
  "data": {
    "tag": { "name": "cat_ears", "type": "general", "count": 182455 },
    "sample_size": 1000,
    "related": [
      { "name": "animal_ears", "type": "general", "count": 731020, "together": 998, "frequency": 0.998 },
      { "name": "cat_girl", "type": "general", "count": 98341, "together": 612, "frequency": 0.612 }
    ]
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [{ code: 404, meaning: 'NOT_FOUND: no tag with that name' }],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/tags/cat_ears/related?limit=10"`,
  },
  {
    id: 'list-artists', method: 'GET', path: '/api/v1/artists', title: 'List Artists',
    description: 'Artist profiles, most posts first.',
    longDescription: 'Artists with a profile on Serika.art (claimed by the artist, or edited by the community). verified is true when the artist proved the profile is theirs.',
    auth: true, permission: 'tags:read',
    params: [
      { name: 'q', type: 'string', description: 'Part of the artist name.' },
      { name: 'verified', type: 'boolean', description: 'true = verified artists only.' },
      { name: 'page', type: 'integer', default: '1', description: 'Page number. Max: 200.' },
      { name: 'limit', type: 'integer', default: '50', description: 'Artists per page. Min: 1, Max: 100.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    {
      "name": "wlop",
      "post_count": 1532,
      "verified": false,
      "claimed_by": null,
      "avatar_url": null,
      "bio": null,
      "socials": {},
      "url": "https://serika.art/artist/wlop"
    }
  ],
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "pagination": { "page": 1, "limit": 50, "has_next": true } }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/artists?q=kuro&verified=true"`,
  },
  {
    id: 'get-artist', method: 'GET', path: '/api/v1/artists/:name', title: 'Get Artist',
    description: 'One artist\'s public profile.',
    longDescription: 'What the artist page shows: post count, verification, bio, social links, avatar and banner. Works for any artist tag; tags nobody has set up return an empty profile. `socials` maps a platform key to a URL; keys include twitter, bluesky, pixiv, fanbox, fantia, patreon, kofi, skeb, vgen, booth, dlsite, cien, youtube, niconico, twitch, tiktok, instagram, facebook, threads, misskey, tumblr, deviantart, artstation, linktree, litlink, carrd, blog and website. More may be added, so treat unknown keys as plain links.',
    auth: true, permission: 'tags:read',
    params: [{ name: 'name', type: 'string', required: true, description: 'Artist tag name (spaces or underscores).' }],
    responseExample: `{
  "success": true,
  "data": {
    "name": "dairi",
    "post_count": 17234,
    "verified": false,
    "claimed_by": null,
    "avatar_url": "https://cdn.serika.art/artists/35969fc7-8ddd-4f6a-88d1-f3181c24c3b9.jpg",
    "banner_url": "https://cdn.serika.art/artists/….jpg",
    "bio": "dairi is an illustrator and member of the doujin circle Mirror Image…",
    "socials": {
      "twitter": "https://x.com/dairi155",
      "pixiv": "https://www.pixiv.net/users/4920496",
      "fanbox": "https://dairi.fanbox.cc/",
      "niconico": "https://www.nicovideo.jp/user/3494232"
    },
    "url": "https://serika.art/artist/dairi",
    "posts_url": "https://serika.art/api/v1/images?tags=dairi"
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    errorCodes: [{ code: 404, meaning: 'NOT_FOUND: no artist tag with that name' }],
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/artists/wlop"`,
  },
  {
    id: 'me', method: 'GET', path: '/api/v1/me', title: 'Me',
    description: 'The key\'s owner, their rate limit, and the key itself.',
    longDescription: 'Works with any valid key, whatever its scopes. Handy for checking a key and showing who a bot is acting as.',
    auth: true,
    responseExample: `{
  "success": true,
  "data": {
    "user": { "id": "abc123", "username": "artist", "avatar_url": null, "rank": "user", "created_at": "2025-09-01T10:00:00.000Z" },
    "rate_limit": { "tier": "premium", "label": "Serika+", "per_minute": 120 },
    "key": {
      "id": 42,
      "name": "Discord bot",
      "scopes": ["images:read", "tags:read", "users:read", "random:read", "comments:read", "favorites:read"],
      "requests": 18234,
      "last_used_at": "2026-12-04T11:58:00.000Z",
      "expires_at": null,
      "created_at": "2026-10-02T10:00:00.000Z"
    }
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/me"`,
  },
  {
    id: 'me-favorites', method: 'GET', path: '/api/v1/me/favorites', title: 'My Favorites',
    description: 'The key owner\'s favorites, newest first.',
    longDescription: 'Favorites are private on Serika.art, so you can only read your own. Cursor-paged.',
    auth: true, permission: 'favorites:read',
    params: [
      { name: 'limit', type: 'integer', default: '20', description: 'Posts per page. Min: 1, Max: 100.' },
      { name: 'cursor', type: 'integer', description: 'next_cursor from the previous page.' },
    ],
    responseExample: `{
  "success": true,
  "data": [
    {
      "id": "6172269", "dbid": "6172269", "post_id": 3086270,
      "url": "https://cdn.serika.art/uploads/image.jpg",
      "thumbnail_url": "https://cdn.serika.art/thumbnails/image.jpg",
      "width": 1920, "height": 1080, "rating": "safe", "is_ai_generated": false,
      "tags": [{ "name": "landscape", "type": "general" }],
      "stats": { "upvotes": 42, "downvotes": 2, "favorites": 15, "views": 1337 },
      "created_at": "2026-01-15T12:00:00.000Z",
      "favorited_at": "2026-11-30T21:12:00.000Z"
    }
  ],
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z", "pagination": { "limit": 20, "next_cursor": null } }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/me/favorites"`,
  },
  {
    id: 'rate-limit-status', method: 'GET', path: '/api/v1/rate_limit', title: 'Rate Limit Status',
    description: 'Where your account stands in every rate limit this minute.',
    longDescription: 'Shows the account-wide limit (bucket "all") and every endpoint limit: how many requests you have used and have left, and seconds until the window resets. Calling it counts against the account-wide limit only.',
    auth: true,
    responseExample: `{
  "success": true,
  "data": {
    "tier": "user",
    "label": "Member",
    "limits": [
      { "bucket": "all", "label": "All requests", "limit": 60, "used": 23, "remaining": 37, "reset_in": 31 },
      { "bucket": "search", "label": "Text search (q, /search)", "limit": 30, "used": 4, "remaining": 26, "reset_in": 31 }
    ]
  },
  "meta": { "timestamp": "2026-12-04T12:00:00.000Z" }
}`,
    curlExample: `curl -H "Authorization: Bearer sk_serika_YOUR_KEY" \\
  "https://serika.art/api/v1/rate_limit"`,
  },
  {
    id: 'api-index', method: 'GET', path: '/api/v1', title: 'API Index',
    description: 'A machine-readable summary of the API: version, docs and terms links, endpoints, auth and rate limits. No API key required.',
    longDescription: 'Returns a fixed JSON document. Unlike other endpoints it is not wrapped in { "success": true, "data": … }.',
    auth: false,
    responseExample: `{
  "name": "SerikaART API",
  "version": "1.0.0",
  "documentation": "https://serika.art/api-docs",
  "terms": "https://serika.art/api-terms",
  "endpoints": {
    "images": { "list": "GET /api/v1/images", "get": "GET /api/v1/images/:id", … },
    …
  },
  "authentication": { "methods": ["Authorization: Bearer <api_key>", "X-API-Key: <api_key>"], "key_format": "sk_serika_*" },
  "rate_limits": { "default": "60 requests/minute", "user_max": "60 requests/minute", … }
}`,
    curlExample: `curl "https://serika.art/api/v1"`,
  },
];
