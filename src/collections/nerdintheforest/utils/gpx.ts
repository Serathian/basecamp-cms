import type { CollectionAfterChangeHook, CollectionSlug } from 'payload'
import fs from 'fs'
import path from 'path'

export interface GpxPoint {
  lat: number
  lon: number
  ele?: number
}

/** Extract track, route, or waypoint coordinates from raw GPX XML. */
export function parseGpxPoints(gpxContent: string): GpxPoint[] {
  const points: GpxPoint[] = []

  const extractPointsByTag = (tagNames: string) => {
    const tagRegex = new RegExp(
      `<(?:${tagNames})\\s+([^>]*?)(?:>([\\s\\S]*?)<\\/(?:${tagNames})>|\\/>)`,
      'gi'
    )
    let match: RegExpExecArray | null
    while ((match = tagRegex.exec(gpxContent)) !== null) {
      const attrs = match[1] || ''
      const inner = match[2] || ''
      const latMatch = attrs.match(/\blat=["']([^"']+)["']/i)
      const lonMatch = attrs.match(/\blon=["']([^"']+)["']/i)
      if (!latMatch || !lonMatch) continue
      const lat = parseFloat(latMatch[1])
      const lon = parseFloat(lonMatch[1])
      const eleMatch = inner.match(/<ele>([^<]+)<\/ele>/i)
      const ele = eleMatch ? parseFloat(eleMatch[1]) : undefined
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
        points.push({ lat, lon, ele })
      }
    }
  }

  extractPointsByTag('trkpt')
  if (points.length === 0) {
    extractPointsByTag('rtept|wpt')
  }

  return points
}

function haversineDistance(a: GpxPoint, b: GpxPoint): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLon = toRad(b.lon - a.lon)
  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLon * sinLon
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** Compute distance, elevation gain/loss, and [lng, lat, ele?] GeoJSON tuples from GPX points. */
export function computeTrailStats(points: GpxPoint[]) {
  let distance = 0
  let elevationGain = 0
  let elevationLoss = 0

  for (let i = 1; i < points.length; i++) {
    distance += haversineDistance(points[i - 1], points[i])
    if (points[i].ele !== undefined && points[i - 1].ele !== undefined) {
      const diff = points[i].ele! - points[i - 1].ele!
      if (diff > 0) {
        elevationGain += diff
      } else {
        elevationLoss += Math.abs(diff)
      }
    }
  }

  const trailGeometry: number[][] = points.map((p) =>
    p.ele !== undefined
      ? [
          Math.round(p.lon * 1000000) / 1000000,
          Math.round(p.lat * 1000000) / 1000000,
          Math.round(p.ele * 10) / 10,
        ]
      : [
          Math.round(p.lon * 1000000) / 1000000,
          Math.round(p.lat * 1000000) / 1000000,
        ]
  )

  return {
    distance_km: Math.round((distance / 1000) * 100) / 100,
    elevation_gain_m: Math.round(elevationGain),
    elevation_loss_m: Math.round(elevationLoss),
    trail_geometry: trailGeometry,
  }
}

/** Build an afterChange hook that parses uploaded GPX files into trail stats and geometry. */
export function createGpxStatsAfterChangeHook(collection: CollectionSlug): CollectionAfterChangeHook {
  return async ({ doc, req, previousDoc }) => {
    if (!doc.gpx_file) return doc
    const currentFileId = typeof doc.gpx_file === 'object' && doc.gpx_file !== null ? doc.gpx_file.id : doc.gpx_file
    const prevFileId = typeof previousDoc?.gpx_file === 'object' && previousDoc.gpx_file !== null ? previousDoc.gpx_file.id : previousDoc?.gpx_file

    if (currentFileId === prevFileId && doc.trail_geometry && Array.isArray(doc.trail_geometry) && doc.trail_geometry.length > 0) {
      return doc
    }

    try {
      const file = await req.payload.findByID({
        collection: 'nitf_media',
        id: currentFileId,
        req,
      })

      if (!file) return doc

      let gpxContent = ''

      if (file.filename) {
        const configuredDir = req.payload.collections?.['nitf_media']?.config?.upload?.staticDir
        const candidateDirs = [configuredDir, 'media/nitf_media', 'nitf_media'].filter(
          (dir): dir is string => Boolean(dir)
        )
        const localFilePath = candidateDirs
          .map((dir) => path.resolve(process.cwd(), dir, file.filename!))
          .find((candidate) => fs.existsSync(candidate))
        if (localFilePath) {
          gpxContent = fs.readFileSync(localFilePath, 'utf8')
        }
      }

      if (!gpxContent && file.url) {
        const localBaseUrl = `http://127.0.0.1:${process.env.PORT || 3000}`
        const targetUrl = file.url.startsWith('http')
          ? file.url
          : `${file.url.startsWith('/') ? localBaseUrl : process.env.PAYLOAD_PUBLIC_SERVER_URL || localBaseUrl}${file.url}`
        const res = await fetch(targetUrl)
        if (res.ok) {
          gpxContent = await res.text()
        }
      }

      if (!gpxContent) return doc

      const points = parseGpxPoints(gpxContent)
      if (points.length < 2) return doc

      const stats = computeTrailStats(points)

      const updated = await req.payload.update({
        collection,
        id: doc.id,
        data: stats,
        req,
      })
      return updated
    } catch (err) {
      req.payload.logger.error(`GPX track processing failed for ${collection} ${doc.id}: ${err}`)
    }

    return doc
  }
}
