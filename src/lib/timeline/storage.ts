import { firebaseAuth } from '../firebase/client'
import { stagedCopyPath, tryMediaCleanup } from './media-staging'

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

type TimelineImageProvider = 'r2' | 'r2-public'

type SignedUrlMapResponse = {
  urls?: Record<string, string | null>
  error?: string
}

type UploadImageResponse = {
  path?: string
  error?: string
}

type DeleteImagesResponse = {
  error?: string
}

const configuredImageProvider = import.meta.env.VITE_TIMELINE_IMAGE_PROVIDER as string | undefined
const configuredImageApiUrl = import.meta.env.VITE_TIMELINE_IMAGE_API_URL as string | undefined
const configuredImagePublicUrl = import.meta.env.VITE_TIMELINE_IMAGE_PUBLIC_URL as string | undefined

const defaultTimelineImageApiUrl = 'https://couple-timeline.gabriel-mazzuco.workers.dev'
const MAX_SIGNED_URLS_PER_BATCH = 100
const normalizedImageProvider = configuredImageProvider?.trim().toLowerCase()
const configuredTimelineImageApiUrl = configuredImageApiUrl?.replace(/\/+$/, '') ?? ''
const explicitTimelineImagePublicUrl = configuredImagePublicUrl?.replace(/\/+$/, '') ?? ''
const hasExplicitTimelineImagePublicUrl = explicitTimelineImagePublicUrl.length > 0

export const timelineImageProvider: TimelineImageProvider =
  normalizedImageProvider === 'r2'
    ? 'r2'
    : normalizedImageProvider === 'r2-public' || normalizedImageProvider === 'r2-dev'
      ? 'r2-public'
      : hasExplicitTimelineImagePublicUrl
      ? 'r2-public'
      : 'r2'

function isR2PublicUrl(value: string) {
  try {
    return new URL(value).hostname.endsWith('.r2.dev')
  } catch {
    return false
  }
}

const timelineImageApiUrl =
  timelineImageProvider === 'r2' &&
  (configuredTimelineImageApiUrl.length === 0 || isR2PublicUrl(configuredTimelineImageApiUrl))
    ? defaultTimelineImageApiUrl
    : configuredTimelineImageApiUrl

const timelineImagePublicUrl =
  explicitTimelineImagePublicUrl || (timelineImageProvider === 'r2-public' ? timelineImageApiUrl : '')

export function validateImageFile(file: File) {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return 'Use apenas imagens JPG, PNG ou WebP.'
  }

  if (file.size > MAX_IMAGE_SIZE) {
    return 'Cada imagem deve ter no máximo 5MB.'
  }

  return null
}

export function validateImageFiles(files: File[]) {
  for (const file of files) {
    const error = validateImageFile(file)

    if (error) {
      return `${file.name}: ${error}`
    }
  }

  return null
}

export function buildPhotoPath(coupleId: string, eventId: string, file: File, index: number) {
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const safeName = file.name
    .replace(/\.[^/.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)

  return `couples/${coupleId}/events/${eventId}/${index}-${crypto.randomUUID()}-${safeName}.${extension}`
}

async function getAccessToken() {
  return firebaseAuth.currentUser?.getIdToken() ?? null
}

function ensureTimelineImageApiUrl() {
  if (!timelineImageApiUrl) {
    throw new Error('Configure VITE_TIMELINE_IMAGE_API_URL para usar imagens no Cloudflare R2.')
  }

  return timelineImageApiUrl
}

function ensureTimelineImagePublicUrl() {
  if (!timelineImagePublicUrl) {
    throw new Error('Configure VITE_TIMELINE_IMAGE_PUBLIC_URL para usar imagens públicas no Cloudflare R2.')
  }

  return timelineImagePublicUrl
}

async function parseImageApiResponse<T extends { error?: string }>(response: Response) {
  const data = (await response.json().catch(() => ({}))) as T

  if (!response.ok || data.error) {
    throw new Error(data.error || 'Não foi possível concluir a operação de imagens.')
  }

  return data
}

async function uploadEventImagesToR2(coupleId: string, eventId: string, files: File[], track?: (paths: string[]) => void) {
  const apiUrl = ensureTimelineImageApiUrl()
  const accessToken = await getAccessToken()

  if (!accessToken) {
    throw new Error('Você precisa estar autenticado para enviar imagens.')
  }

  const uploaded: string[] = []
  const attempted: string[] = []

  try {
    for (const [index, file] of files.entries()) {
      const path = buildPhotoPath(coupleId, eventId, file, index)
      const formData = new FormData()
      formData.set('coupleId', coupleId)
      formData.set('eventId', eventId)
      formData.set('path', path)
      formData.set('file', file)

      const response = await fetch(`${apiUrl}/api/images/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      }).catch((error) => {
        attempted.push(path)
        track?.([path])
        throw error
      })
      if (response.status !== 409) { attempted.push(path); track?.([path]) }
      const data = await parseImageApiResponse<UploadImageResponse>(response)

      if (data.path !== path) {
        throw new Error('A API de imagens não retornou o path enviado.')
      }

      uploaded.push(data.path)
    }

    return uploaded
  } catch (error) {
    if (!track) await tryMediaCleanup(attempted, removeEventImages)

    throw error
  }
}

export async function uploadEventImages(coupleId: string, eventId: string, files: File[], track?: (paths: string[]) => void) {
  if (!files.length) return []
  const validationError = validateImageFiles(files)

  if (validationError) {
    throw new Error(validationError)
  }

  if (timelineImageProvider === 'r2') {
    return uploadEventImagesToR2(coupleId, eventId, files, track)
  }

  if (timelineImageProvider === 'r2-public') {
    throw new Error('O modo R2 público é apenas para leitura. Use o Worker para enviar novas imagens.')
  }

  throw new Error('Configure o serviço de imagens da Cloudflare.')
}

async function removeEventImagesFromR2(paths: string[]) {
  if (paths.length === 0) {
    return
  }

  const apiUrl = ensureTimelineImageApiUrl()
  const accessToken = await getAccessToken()

  if (!accessToken) {
    throw new Error('Você precisa estar autenticado para remover imagens.')
  }

  const response = await fetch(`${apiUrl}/api/images/delete`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ paths }),
  })

  await parseImageApiResponse<DeleteImagesResponse>(response)
}

export async function copyEventImages(paths: string[], targetCoupleId: string, track?: (paths: string[]) => void) {
  if (!paths.length) return new Map<string, string>()
  const token = await getAccessToken()
  if (!token) throw new Error('Você precisa estar autenticado para mover imagens.')
  const unique = [...new Set(paths)]
  const operationId = crypto.randomUUID()
  const expected = unique.map((path, index) => stagedCopyPath(path, targetCoupleId, operationId, index))
  let cleanupPaths: string[] = []
  try {
    const response = await fetch(`${ensureTimelineImageApiUrl()}/api/images/copy`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths: unique, targetCoupleId, operationId }),
    }).catch((error) => {
      cleanupPaths = expected
      track?.(expected)
      throw error
    })
    if (response.status !== 409) { cleanupPaths = expected; track?.(expected) }
    const data = await parseImageApiResponse<{ paths?: Record<string, string>; error?: string }>(response)
    if (!data.paths || unique.some((path, index) => data.paths?.[path] !== expected[index])) {
      throw new Error('Não foi possível confirmar todas as imagens copiadas. Atualize o aplicativo e tente novamente.')
    }
    return new Map(Object.entries(data.paths))
  } catch (error) {
    if (!track) await tryMediaCleanup(cleanupPaths, removeEventImages)
    throw error
  }
}

export async function removeEventImages(paths: string[]) {
  if (timelineImageProvider === 'r2') {
    for (const batch of splitIntoBatches([...new Set(paths)], 100)) await removeEventImagesFromR2(batch)
    return
  }

  if (timelineImageProvider === 'r2-public') {
    throw new Error('O modo R2 público é apenas para leitura. Use o Worker para remover imagens.')
  }

  throw new Error('Configure o serviço de imagens da Cloudflare.')
}

function splitIntoBatches<T>(items: T[], batchSize: number) {
  const batches: T[][] = []

  for (let index = 0; index < items.length; index += batchSize) {
    batches.push(items.slice(index, index + batchSize))
  }

  return batches
}

async function signR2ImageBatch(apiUrl: string, accessToken: string | null, paths: string[]) {
  const headers = new Headers({
    'Content-Type': 'application/json',
  })

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`)
  }

  const response = await fetch(`${apiUrl}/api/images/sign-read`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ paths }),
  })
  const data = (await response.json().catch(() => ({}))) as SignedUrlMapResponse

  if (!response.ok || data.error || !data.urls) {
    throw new Error(data.error || 'Não foi possível preparar as imagens da timeline.')
  }

  return paths.map((path) => [path, data.urls?.[path] ?? null] as const)
}

async function createR2SignedUrlMap(paths: string[]) {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)))

  if (uniquePaths.length === 0) {
    return new Map<string, string | null>()
  }

  const apiUrl = ensureTimelineImageApiUrl()
  const accessToken = await getAccessToken()
  const entries: Array<readonly [string, string | null]> = []

  for (const batch of splitIntoBatches(uniquePaths, MAX_SIGNED_URLS_PER_BATCH)) {
    entries.push(...(await signR2ImageBatch(apiUrl, accessToken, batch)))
  }

  return new Map(entries)
}

function buildPublicImageUrl(baseUrl: string, path: string) {
  return `${baseUrl}/${path.split('/').map(encodeURIComponent).join('/')}`
}

function createR2PublicUrlMap(paths: string[]) {
  const uniquePaths = Array.from(new Set(paths.filter(Boolean)))

  if (uniquePaths.length === 0) {
    return new Map<string, string | null>()
  }

  const publicUrl = ensureTimelineImagePublicUrl()

  return new Map(uniquePaths.map((path) => [path, buildPublicImageUrl(publicUrl, path)]))
}

export async function createSignedUrl(path: string) {
  if (timelineImageProvider === 'r2') {
    return createR2SignedUrlMap([path]).then((urls) => urls.get(path) ?? null)
  }

  if (timelineImageProvider === 'r2-public') {
    return createR2PublicUrlMap([path]).get(path) ?? null
  }

  return null
}

export async function createSignedUrlMap(paths: string[]) {
  if (timelineImageProvider === 'r2') {
    return createR2SignedUrlMap(paths)
  }

  if (timelineImageProvider === 'r2-public') {
    return createR2PublicUrlMap(paths)
  }

  return new Map<string, string | null>()
}
