import { QueryError, type CollectionBeforeOperationHook, type PayloadRequest } from 'payload'
import { sql } from '@payloadcms/db-postgres'
import { hasFieldPassAccess } from '@/collections/users/access/fieldPass'

export interface RestrictedWhereHookOptions {
  wherePrefixes?: readonly string[]
  joinWherePrefixes?: Record<string, readonly string[]>
}

function collectRestrictedWhereViolations(
  where: unknown,
  restrictedPrefixes: readonly string[],
  violations: Array<{ path: string }>,
): void {
  if (!where || typeof where !== 'object') {
    return
  }

  if (Array.isArray(where)) {
    for (const item of where) {
      collectRestrictedWhereViolations(item, restrictedPrefixes, violations)
    }
    return
  }

  for (const [rawKey, value] of Object.entries(where as Record<string, unknown>)) {
    const lowerKey = rawKey.toLowerCase()
    if ((lowerKey === 'and' || lowerKey === 'or') && Array.isArray(value)) {
      for (const nested of value) {
        collectRestrictedWhereViolations(nested, restrictedPrefixes, violations)
      }
      continue
    }

    const normalizedPath = rawKey.replace(/__/g, '.')
    const isRestricted = restrictedPrefixes.some(
      (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}.`),
    )
    if (isRestricted) {
      violations.push({ path: normalizedPath })
    }
  }
}

export function assertNoRestrictedWherePaths(
  where: unknown,
  restrictedPrefixes: readonly string[],
): void {
  if (!where || restrictedPrefixes.length === 0) {
    return
  }
  const violations: Array<{ path: string }> = []
  collectRestrictedWhereViolations(where, restrictedPrefixes, violations)
  if (violations.length > 0) {
    throw new QueryError(violations)
  }
}

function extractSortTokens(sort: unknown): string[] {
  if (!sort) return []
  const rawList = Array.isArray(sort) ? sort : [sort]
  const tokens: string[] = []
  for (const item of rawList) {
    if (typeof item !== 'string') continue
    for (const part of item.split(',')) {
      const trimmed = part.trim()
      if (trimmed) {
        tokens.push(trimmed)
      }
    }
  }
  return tokens
}

export function assertNoRestrictedSortPaths(
  sort: unknown,
  restrictedPrefixes: readonly string[],
): void {
  if (!sort || restrictedPrefixes.length === 0) {
    return
  }
  const violations: Array<{ path: string }> = []
  for (const token of extractSortTokens(sort)) {
    const stripped = token.replace(/^[-+]+/, '').trim()
    if (!stripped) continue
    const normalizedPath = stripped.replace(/__/g, '.')
    const isRestricted = restrictedPrefixes.some(
      (prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}.`),
    )
    if (isRestricted) {
      violations.push({ path: normalizedPath })
    }
  }
  if (violations.length > 0) {
    throw new QueryError(violations)
  }
}

export function createRestrictedWhereBeforeOperationHook(
  options: RestrictedWhereHookOptions,
): CollectionBeforeOperationHook {
  return async ({ args, operation, overrideAccess, req }) => {
    if (
      operation !== 'read' &&
      operation !== 'count' &&
      operation !== 'readDistinct' &&
      operation !== 'countVersions'
    ) {
      return args
    }

    if (overrideAccess || (await hasFieldPassAccess(req))) {
      return args
    }

    if (options.wherePrefixes?.length) {
      if ('where' in args && args.where) {
        assertNoRestrictedWherePaths(args.where, options.wherePrefixes)
      }
      if ('sort' in args && args.sort) {
        assertNoRestrictedSortPaths(args.sort, options.wherePrefixes)
      }
    }

    if (
      options.joinWherePrefixes &&
      'joins' in args &&
      args.joins &&
      typeof args.joins === 'object'
    ) {
      const joinsRecord = args.joins as Record<string, unknown>
      for (const [joinPath, prefixes] of Object.entries(options.joinWherePrefixes)) {
        const joinEntry = joinsRecord[joinPath]
        if (joinEntry && typeof joinEntry === 'object') {
          if ('where' in joinEntry && joinEntry.where) {
            assertNoRestrictedWherePaths(joinEntry.where, prefixes)
          }
          if ('sort' in joinEntry && joinEntry.sort) {
            assertNoRestrictedSortPaths(joinEntry.sort, prefixes)
          }
        }
      }
    }

    return args
  }
}

interface DrizzleExecutor {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows?: Array<Record<string, unknown>> }>
}

function getDrizzle(req?: PayloadRequest | null): DrizzleExecutor | null {
  const db = req?.payload?.db as { drizzle?: DrizzleExecutor } | undefined
  return db?.drizzle ?? null
}

function getRequestContext(req?: PayloadRequest | null): Record<string, unknown> | null {
  if (!req) return null
  if (!req.context) {
    req.context = {}
  }
  return req.context as Record<string, unknown>
}

export async function getLockedCountsByArea(req?: PayloadRequest | null): Promise<Map<number, number>> {
  const ctx = getRequestContext(req)
  if (ctx?.__nitfLockedCountsByArea instanceof Map) {
    return ctx.__nitfLockedCountsByArea as Map<number, number>
  }

  const counts = new Map<number, number>()
  const drizzle = getDrizzle(req)
  if (!drizzle) {
    if (ctx) ctx.__nitfLockedCountsByArea = counts
    return counts
  }

  try {
    const res = await drizzle.execute(sql`
      SELECT area_id, COUNT(*)::int AS cnt
      FROM nitf_locations
      WHERE access_tier = 'field_pass' AND area_id IS NOT NULL
      GROUP BY area_id
    `)
    for (const row of res.rows ?? []) {
      const areaId = Number(row.area_id)
      const cnt = Number(row.cnt)
      if (Number.isInteger(areaId) && Number.isFinite(cnt)) {
        counts.set(areaId, cnt)
      }
    }
  } catch {
    // Gracefully return empty counts if table is unavailable during partial unit tests
  }

  if (ctx) ctx.__nitfLockedCountsByArea = counts
  return counts
}

export async function getLockedDispatchIds(req?: PayloadRequest | null): Promise<number[]> {
  const ctx = getRequestContext(req)
  if (Array.isArray(ctx?.__nitfLockedDispatchIds)) {
    return ctx.__nitfLockedDispatchIds as number[]
  }

  const ids: number[] = []
  const drizzle = getDrizzle(req)
  if (!drizzle) {
    if (ctx) ctx.__nitfLockedDispatchIds = ids
    return ids
  }

  try {
    const res = await drizzle.execute(sql`
      SELECT DISTINCT d_id FROM (
        SELECT r.parent_id AS d_id
        FROM nitf_dispatches_rels r
        INNER JOIN nitf_locations l ON l.id = r.nitf_locations_id
        WHERE r.path = 'locations'
          AND l.access_tier = 'field_pass'
        UNION
        SELECT g._parent_id AS d_id
        FROM nitf_dispatches_gallery g
        INNER JOIN nitf_locations l ON l.id = g.location_id
        WHERE l.access_tier = 'field_pass'
      ) locked_dispatches
      WHERE d_id IS NOT NULL
    `)
    for (const row of res.rows ?? []) {
      const id = Number(row.d_id)
      if (Number.isInteger(id) && id > 0) {
        ids.push(id)
      }
    }
  } catch {
    // Gracefully return empty list if tables unavailable
  }

  if (ctx) ctx.__nitfLockedDispatchIds = ids
  return ids
}

export async function getDispatchIdsWithGpx(req?: PayloadRequest | null): Promise<Set<number>> {
  const ctx = getRequestContext(req)
  if (ctx?.__nitfDispatchIdsWithGpx instanceof Set) {
    return ctx.__nitfDispatchIdsWithGpx as Set<number>
  }

  const ids = new Set<number>()
  const drizzle = getDrizzle(req)
  if (!drizzle) {
    if (ctx) ctx.__nitfDispatchIdsWithGpx = ids
    return ids
  }

  try {
    const res = await drizzle.execute(sql`
      SELECT id FROM nitf_dispatches WHERE gpx_file_id IS NOT NULL
    `)
    for (const row of res.rows ?? []) {
      const id = Number(row.id)
      if (Number.isInteger(id) && id > 0) {
        ids.add(id)
      }
    }
  } catch {
    // Gracefully fall back
  }

  if (ctx) ctx.__nitfDispatchIdsWithGpx = ids
  return ids
}

export async function getLockedMediaIds(req?: PayloadRequest | null): Promise<number[]> {
  const ctx = getRequestContext(req)
  if (Array.isArray(ctx?.__nitfLockedMediaIds)) {
    return ctx.__nitfLockedMediaIds as number[]
  }

  const lockedIds: number[] = []
  const drizzle = getDrizzle(req)
  if (!drizzle) {
    if (ctx) ctx.__nitfLockedMediaIds = lockedIds
    return lockedIds
  }

  try {
    const res = await drizzle.execute(sql`
      WITH locked_dispatches AS (
        SELECT DISTINCT d_id FROM (
          SELECT r.parent_id AS d_id
          FROM nitf_dispatches_rels r
          INNER JOIN nitf_locations l ON l.id = r.nitf_locations_id
          WHERE r.path = 'locations'
            AND l.access_tier = 'field_pass'
          UNION
          SELECT g._parent_id AS d_id
          FROM nitf_dispatches_gallery g
          INNER JOIN nitf_locations l ON l.id = g.location_id
          WHERE l.access_tier = 'field_pass'
        ) ld
        WHERE d_id IS NOT NULL
      ),
      public_media AS (
        SELECT cover_image_id AS media_id FROM nitf_locations WHERE access_tier = 'public' AND cover_image_id IS NOT NULL
        UNION
        SELECT hero_image_id AS media_id FROM nitf_dispatches d
        WHERE d.status = 'published'
          AND d.hero_image_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM locked_dispatches ld WHERE ld.d_id = d.id)
        UNION
        SELECT g.image_id AS media_id FROM nitf_dispatches_gallery g
        INNER JOIN nitf_dispatches d ON d.id = g._parent_id
        WHERE d.status = 'published'
          AND g.image_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM locked_dispatches ld WHERE ld.d_id = d.id)
        UNION
        SELECT hero_image_id AS media_id FROM nitf_areas WHERE hero_image_id IS NOT NULL
        UNION
        SELECT image_id AS media_id FROM nitf_gear_items WHERE image_id IS NOT NULL
        UNION
        SELECT hero_image_id AS media_id FROM nitf_gear_reviews WHERE status = 'published' AND hero_image_id IS NOT NULL
      ),
      private_only_media AS (
        SELECT cover_image_id AS media_id FROM nitf_locations WHERE access_tier = 'field_pass' AND cover_image_id IS NOT NULL
        UNION
        SELECT hero_image_id AS media_id FROM nitf_dispatches d
        WHERE d.hero_image_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM locked_dispatches ld WHERE ld.d_id = d.id)
        UNION
        SELECT g.image_id AS media_id FROM nitf_dispatches_gallery g
        WHERE g.image_id IS NOT NULL
          AND EXISTS (SELECT 1 FROM locked_dispatches ld WHERE ld.d_id = g._parent_id)
      )
      SELECT DISTINCT media_id FROM (
        -- Unconditionally gate ALL media attached as a dispatch gpx_file (public & private)
        SELECT gpx_file_id AS media_id FROM nitf_dispatches WHERE gpx_file_id IS NOT NULL
        UNION
        -- Unconditionally gate ALL GPX media by MIME type or filename
        SELECT id AS media_id FROM nitf_media
        WHERE mime_type ILIKE '%gpx%' OR filename ILIKE '%.gpx'
        UNION
        -- Gate media exclusively attached to field_pass locations or private dispatches
        SELECT p.media_id
        FROM private_only_media p
        WHERE NOT EXISTS (SELECT 1 FROM public_media pm WHERE pm.media_id = p.media_id)
      ) gated
      WHERE media_id IS NOT NULL
    `)

    for (const row of res.rows ?? []) {
      const id = Number(row.media_id)
      if (Number.isInteger(id) && id > 0) {
        lockedIds.push(id)
      }
    }
  } catch {
    // Gracefully return empty list if tables unavailable
  }

  if (ctx) ctx.__nitfLockedMediaIds = lockedIds
  return lockedIds
}
