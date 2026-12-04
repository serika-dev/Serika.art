import { NextRequest } from 'next/server';
import { createHash } from 'crypto';
import { query as dbQuery } from '@/lib/db';
import { validateApiKey, apiResponse, apiError } from '@/lib/apiAuth';
import { swr } from '@/lib/apiCache';
import { publicImageFilter, ratingFilter } from '@/lib/contentFilters';
import {
  SqlParams, TagRef, resolveTags, hasAllTagsSql, textSearchSql,
  randomRows, cachedCount, approximateImageCount,
} from '@/lib/imageSearch';

// Everything the response uses – skips the metadata JSONB and moderation columns
const V1_COLUMNS = `i.id, i.sequential_id, i.user_id, i.username, i.url, i.thumbnail_url,
  i.width, i.height, i.file_size, i.content_type, i.rating, i.is_ai_generated,
  i.source, i.description, i.upvotes, i.downvotes, i.favorites, i.views,
  i.created_at, i.updated_at`;

// GET /api/v1/images - List images with pagination and filters
export async function GET(request: NextRequest) {
  try {
    // Validate API key
    // Text search and random sampling are the expensive listings
    const bucketParams = request.nextUrl.searchParams;
    const bucket = bucketParams.get('q') ? 'search' : bucketParams.get('sort') === 'random' ? 'random' : undefined;
    const validation = await validateApiKey(request, ['images:read'], bucket);
    if (!validation.valid) {
      return apiError(validation.error!, validation.statusCode!, 'UNAUTHORIZED');
    }

    const searchParams = request.nextUrl.searchParams;
    // Danbooru-style page=b<post_id> / page=a<post_id>: the posts just below or
    // above a post id, highest or lowest first, without paging up to them
    const pageParam = searchParams.get('page') || '1';
    const idPage = /^([ab])(\d+)$/i.exec(pageParam);
    // "|| default" also covers non-numbers, which would otherwise reach SQL as NaN
    const page = idPage ? 1 : Math.max(1, parseInt(pageParam) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20') || 20));
    const tagNames = searchParams.get('tags')?.split(',').filter(Boolean) || [];
    const ratings = searchParams.get('ratings')?.split(',').filter(Boolean) || [];
    const sort = searchParams.get('sort') || (idPage ? (idPage[1].toLowerCase() === 'b' ? 'id_desc' : 'id') : 'newest');
    const aiOnly = searchParams.get('ai') === 'true';
    const search = searchParams.get('q') || '';
    const userId = searchParams.get('user_id');
    const minWidth = parseInt(searchParams.get('min_width') || '0');
    const minHeight = parseInt(searchParams.get('min_height') || '0');
    // Keyset paging for walking the whole listing: the post_id of the last
    // image on the previous page. Deep page numbers get slow (OFFSET reads
    // every skipped row); a cursor costs the same on every page.
    const cursorParam = searchParams.get('cursor');
    const cursor = cursorParam === null ? null : Number(cursorParam);
    const byId = sort === 'id' || sort === 'id_desc';
    const keyset = byId || sort === 'newest' || sort === 'oldest';
    if (cursor !== null) {
      if (!Number.isInteger(cursor) || cursor < 1) {
        return apiError('cursor must be a post_id from a previous response', 400, 'INVALID_CURSOR');
      }
      if (!keyset) {
        return apiError('cursor only works with sort=newest, oldest, id or id_desc', 400, 'INVALID_CURSOR');
      }
      // Date sorts look up the cursor post's timestamp, so it has to exist
      if (!byId) {
        const found = await dbQuery(`SELECT 1 FROM images WHERE sequential_id = $1`, [cursor]);
        if (found.rowCount === 0) {
          return apiError('cursor does not match any post', 400, 'INVALID_CURSOR');
        }
      }
    }

    // Post id range, e.g. after_id=1000000&sort=id to start partway through the archive
    const idBound = (name: string) => {
      const v = searchParams.get(name);
      return v === null ? null : Number(v);
    };
    let afterId = idBound('after_id');
    let beforeId = idBound('before_id');
    for (const [name, v] of [['after_id', afterId], ['before_id', beforeId]] as const) {
      if (v !== null && (!Number.isInteger(v) || v < 0)) {
        return apiError(`${name} must be a post_id`, 400, 'INVALID_ID');
      }
    }
    if (idPage) {
      const n = Number(idPage[2]);
      if (idPage[1].toLowerCase() === 'b') beforeId = beforeId === null ? n : Math.min(beforeId, n);
      else afterId = afterId === null ? n : Math.max(afterId, n);
    }

    // Upload date range. A bare date (2026-01-31) covers that whole day, in UTC.
    const dateBound = (name: string, endOfDay: boolean): Date | null | 'bad' => {
      const v = searchParams.get(name);
      if (v === null || v === '') return null;
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(v);
      const d = new Date(dateOnly ? `${v}T00:00:00Z` : v);
      if (Number.isNaN(d.getTime())) return 'bad';
      if (dateOnly && endOfDay) d.setUTCDate(d.getUTCDate() + 1);
      return d;
    };
    const createdAfter = dateBound('created_after', false);
    const createdBefore = dateBound('created_before', true);
    for (const [name, v] of [['created_after', createdAfter], ['created_before', createdBefore]] as const) {
      if (v === 'bad') {
        return apiError(`${name} must be a date like 2026-01-31 or an ISO timestamp`, 400, 'INVALID_DATE');
      }
    }

    const skip = (page - 1) * limit;

    // Build query
    const sql = new SqlParams();
    const whereClauses: string[] = [publicImageFilter()];

    if (userId) {
      whereClauses.push(`i.user_id = ${sql.add(userId)}`);
    }

    // Resolve tag names to IDs; every tag becomes an indexed EXISTS probe
    let tagRefs: TagRef[] = [];
    if (tagNames.length > 0) {
      const { found, missing } = await resolveTags(tagNames);
      if (found.length === 0) {
        return apiResponse([], {
          pagination: { page, limit, total: 0, pages: 0, next_cursor: null },
        });
      }
      if (missing.length > 0) {
        return apiError('One or more specified tags were not found', 404, 'TAG_NOT_FOUND');
      }
      tagRefs = found;
      whereClauses.push(...hasAllTagsSql('i', found, sql));
    }

    const rFilter = ratingFilter(ratings, sql.next);
    if (rFilter) {
      whereClauses.push(`i.${rFilter.clause}`);
      sql.values.push(...rFilter.params);
    }

    if (aiOnly) {
      whereClauses.push(`i.is_ai_generated = TRUE`);
    }

    if (minWidth > 0) {
      whereClauses.push(`i.width >= ${sql.add(minWidth)}`);
    }

    if (minHeight > 0) {
      whereClauses.push(`i.height >= ${sql.add(minHeight)}`);
    }

    if (search) {
      whereClauses.push(await textSearchSql('i', search, sql));
    }

    if (afterId !== null) {
      whereClauses.push(`i.sequential_id > ${sql.add(afterId)}`);
    }

    if (beforeId !== null) {
      whereClauses.push(`i.sequential_id < ${sql.add(beforeId)}`);
    }

    // created_after includes its own day; created_before includes the whole of a bare date
    if (createdAfter instanceof Date) {
      whereClauses.push(`i.created_at >= ${sql.add(createdAfter)}`);
    }
    if (createdBefore instanceof Date) {
      const bareDate = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.get('created_before') || '');
      whereClauses.push(`i.created_at ${bareDate ? '<' : '<='} ${sql.add(createdBefore)}`);
    }

    // Determine sort
    // post id breaks ties so pages never skip or repeat posts with the same timestamp
    let sortClause = 'i.created_at DESC, i.sequential_id DESC';
    if (sort === 'popular') {
      sortClause = 'i.upvotes DESC, i.views DESC';
    } else if (sort === 'favorites') {
      sortClause = 'i.favorites DESC';
    } else if (sort === 'views') {
      sortClause = 'i.views DESC';
    } else if (sort === 'oldest') {
      sortClause = 'i.created_at ASC, i.sequential_id ASC';
    } else if (sort === 'id') {
      sortClause = 'i.sequential_id ASC';
    } else if (sort === 'id_desc') {
      sortClause = 'i.sequential_id DESC';
    }

    const where = whereClauses.join(' AND ');
    const queryParams = sql.values;

    // The cursor only narrows the page query; the total still counts the whole listing.
    // Its timestamp is read in SQL, since JS dates would drop the microseconds.
    let pageWhere = where;
    const pageParams = [...queryParams];
    if (cursor !== null) {
      pageParams.push(cursor);
      const after = sort === 'oldest' || sort === 'id';
      pageWhere += byId
        ? ` AND i.sequential_id ${after ? '>' : '<'} $${pageParams.length}`
        : ` AND (i.created_at, i.sequential_id) ${after ? '>' : '<'}
        (SELECT c.created_at, c.sequential_id FROM images c WHERE c.sequential_id = $${pageParams.length})`;
    }

    // Broad listings answer with an estimate while the exact count is cached in the background
    let estimate: number | null = null;
    if (!search && !userId && !minWidth && !minHeight) {
      estimate = tagRefs.length > 0 ? Math.min(...tagRefs.map((t) => t.count)) : await approximateImageCount();
      // Scale it to the share of post ids the range covers
      if (afterId !== null || beforeId !== null) {
        const maxId = Number((await dbQuery(`SELECT max(sequential_id) AS m FROM images`)).rows[0].m) || 1;
        const span = (beforeId ?? maxId + 1) - (afterId ?? 0) - 1;
        estimate = Math.round(estimate * Math.min(1, Math.max(0, span) / maxId));
      }
    }

    // Text search can't use an index for the count (it would read every post,
    // 15 s+), so its total is an estimate: the posts carrying the matching tags
    const countPromise = search
      ? Promise.all([
          dbQuery(
            `SELECT COALESCE(SUM(count), 0) AS n FROM (
               SELECT count FROM tags WHERE name ILIKE $1 ORDER BY count DESC LIMIT 50
             ) t`,
            [`%${search}%`]
          ),
          approximateImageCount(),
        ]).then(([r, all]) => ({ total: Math.min(all, Number(r.rows[0].n)), estimated: true }))
      : cachedCount(
          `count:v1images:${createHash('sha1').update(where + JSON.stringify(queryParams)).digest('hex')}`,
          `SELECT COUNT(*) as count FROM images i WHERE ${where}`,
          queryParams,
          { estimate }
        );

    const pageSql = `SELECT ${V1_COLUMNS}, u.username as u_username
             FROM images i
             LEFT JOIN users u ON u.id = i.user_id
             WHERE ${pageWhere}
             ORDER BY ${sortClause}
             LIMIT $${pageParams.length + 1} OFFSET $${pageParams.length + 2}`;
    const pageValues = [...pageParams, limit, cursor !== null ? 0 : skip];
    const fetchPage = () => dbQuery(pageSql, pageValues).then((r) => r.rows);

    // Get count and results in parallel
    const [{ total }, rows] = await Promise.all([
      countPromise,
      sort === 'random'
        ? randomRows({
            select: `${V1_COLUMNS}, u.username as u_username`,
            joins: 'LEFT JOIN users u ON u.id = i.user_id',
            where,
            params: queryParams,
            limit,
          })
        : search
          ? // Text search pages cost up to a second or two; identical ones share
            // the result for a minute (dates stay ISO strings in the cache)
            swr(
              `api:v1:images:q:${createHash('sha1').update(pageSql + JSON.stringify(pageValues)).digest('hex')}`,
              60,
              fetchPage
            )
          : fetchPage(),
    ]);
    const imagesResult = { rows };

    const images = imagesResult.rows;
    const nextCursor =
      keyset && images.length === limit
        ? images[images.length - 1].sequential_id
        : null;

    if (images.length === 0) {
      return apiResponse([], {
        pagination: { page, limit, total, pages: Math.ceil(total / limit), next_cursor: null },
      });
    }

    // Fetch tags in one batch
    const imageIds = images.map(img => img.id);
    const tagsResult = await dbQuery(
      `SELECT it.image_id, t.name, t.type
       FROM image_tags it
       JOIN tags t ON t.id = it.tag_id
       WHERE it.image_id = ANY($1)`,
      [imageIds]
    );

    const tagsByImage = new Map<number, any[]>();
    for (const row of tagsResult.rows) {
      const list = tagsByImage.get(row.image_id) || [];
      list.push({ name: row.name, type: row.type });
      tagsByImage.set(row.image_id, list);
    }

    // Format response
    const formattedImages = images.map((img) => ({
      id: String(img.id),
      dbid: String(img.id),
      post_id: img.sequential_id,
      url: img.url,
      thumbnail_url: img.thumbnail_url,
      width: img.width,
      height: img.height,
      file_size: img.file_size,
      content_type: img.content_type,
      rating: img.rating,
      is_ai_generated: img.is_ai_generated,
      source: img.source || null,
      description: img.description || null,
      tags: tagsByImage.get(img.id) || [],
      stats: {
        upvotes: img.upvotes || 0,
        downvotes: img.downvotes || 0,
        favorites: img.favorites || 0,
        views: img.views || 0,
      },
      user: {
        id: img.user_id || null,
        username: img.u_username || img.username || 'Anonymous',
      },
      created_at: img.created_at,
      updated_at: img.updated_at,
    }));

    return apiResponse(formattedImages, {
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        has_next: cursor !== null ? nextCursor !== null : page < Math.ceil(total / limit),
        has_prev: page > 1,
        next_cursor: nextCursor,
      },
    });
  } catch (error) {
    console.error('API v1 images error:', error);
    return apiError('Internal server error', 500, 'INTERNAL_ERROR');
  }
}
