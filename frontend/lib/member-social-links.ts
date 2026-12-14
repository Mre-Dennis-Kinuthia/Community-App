import { z } from "zod"

export type MemberSocialLinks = {
  linkedin?: string
  website?: string
}

export const memberSocialLinksSchema = z
  .object({
    linkedin: z.union([z.string(), z.null()]).optional(),
    website: z.union([z.string(), z.null()]).optional(),
  })
  .optional()
  .nullable()

/** Parse JSON from MemberProfile.socialLinks */
export function parseMemberSocialLinks(raw: unknown): MemberSocialLinks {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {}
  const record = raw as Record<string, unknown>
  const linkedin = typeof record.linkedin === "string" ? record.linkedin.trim() : ""
  const website = typeof record.website === "string" ? record.website.trim() : ""
  const out: MemberSocialLinks = {}
  if (linkedin) out.linkedin = linkedin
  if (website) out.website = website
  return out
}

/** Normalize user input to a canonical LinkedIn profile URL, or null if empty/invalid. */
export function normalizeLinkedInUrl(input: string): string | null {
  return validateLinkedInUrl(input).normalizedUrl
}

export function validateLinkedInInput(input: string): string | null {
  if (!input.trim()) return null
  if (!validateLinkedInUrl(input).valid) {
    return "Enter a valid LinkedIn profile URL (e.g. linkedin.com/in/yourname)."
  }
  return null
}

export type LinkedInValidationResult = {
  valid: boolean
  normalizedUrl: string | null
  corrected: boolean
  reason: string | null
  requiresHumanReview: boolean
  classification:
    | "valid"
    | "automatically_correctable"
    | "requires_member_correction"
    | "requires_administrative_review"
}

const LINKEDIN_HOSTS = new Set(["linkedin.com", "www.linkedin.com", "m.linkedin.com", "mobile.linkedin.com"])
const PROFILE_IDENTIFIER_RE = /^[a-z0-9_-]+$/i

/**
 * Validate only the structure of a personal LinkedIn profile URL.
 * This deliberately does not verify account ownership or existence.
 */
export function validateLinkedInUrl(input: string): LinkedInValidationResult {
  const original = input
  const trimmed = input.trim()
  const base: LinkedInValidationResult = {
    valid: false,
    normalizedUrl: null,
    corrected: false,
    reason: null,
    requiresHumanReview: false,
    classification: "requires_member_correction",
  }

  if (!trimmed) {
    return { ...base, reason: "A LinkedIn profile URL is required." }
  }

  let candidate = trimmed
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate.replace(/^\/+/, "")}`
  }

  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return { ...base, reason: "The LinkedIn URL is malformed." }
  }

  if (!/^https?:$/i.test(url.protocol)) {
    return { ...base, reason: "Only HTTP or HTTPS LinkedIn URLs are allowed." }
  }
  if (url.username || url.password) {
    return { ...base, reason: "LinkedIn URLs containing credentials are not allowed." }
  }
  if (url.port) {
    return { ...base, reason: "LinkedIn URLs with an unexpected port are not allowed." }
  }

  const host = url.hostname.toLowerCase()
  if (!LINKEDIN_HOSTS.has(host)) {
    return {
      ...base,
      reason: "The URL is not an accepted LinkedIn domain.",
      requiresHumanReview: host.endsWith(".linkedin.com"),
      classification: host.endsWith(".linkedin.com")
        ? "requires_administrative_review"
        : "requires_member_correction",
    }
  }

  let decodedPath: string
  try {
    decodedPath = decodeURIComponent(url.pathname)
  } catch {
    return { ...base, reason: "The LinkedIn URL contains malformed encoding." }
  }

  const segments = decodedPath.split("/").filter(Boolean)
  if (segments.length !== 2 || segments[0].toLowerCase() !== "in") {
    return {
      ...base,
      reason: "A personal LinkedIn profile must use the /in/{identifier} path.",
      requiresHumanReview: segments.length > 0 && segments[0].toLowerCase() !== "in",
      classification:
        segments.length > 0 && segments[0].toLowerCase() !== "in"
          ? "requires_administrative_review"
          : "requires_member_correction",
    }
  }

  const rawIdentifier = segments[1]
  const identifier = rawIdentifier.trim()
  if (!identifier) {
    return { ...base, reason: "The LinkedIn profile identifier is missing." }
  }
  if (/[\s]/u.test(identifier)) {
    return { ...base, reason: "The LinkedIn profile identifier contains whitespace." }
  }
  if (!PROFILE_IDENTIFIER_RE.test(identifier)) {
    return {
      ...base,
      reason: "The LinkedIn profile identifier contains unsupported characters.",
      requiresHumanReview: true,
      classification: "requires_administrative_review",
    }
  }

  const normalizedUrl = `https://www.linkedin.com/in/${identifier}`
  const corrected = original !== normalizedUrl
  return {
    valid: true,
    normalizedUrl,
    corrected,
    reason: null,
    requiresHumanReview: false,
    classification: corrected ? "automatically_correctable" : "valid",
  }
}

export function normalizeWebsiteUrl(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) return null

  let candidate = trimmed
  if (!/^https?:\/\//i.test(candidate)) {
    candidate = `https://${candidate.replace(/^\/+/, "")}`
  }

  try {
    const url = new URL(candidate)
    if (!url.hostname.includes(".")) return null
    url.hash = ""
    return url.toString().replace(/\/$/, "")
  } catch {
    return null
  }
}

/** Build payload for Prisma JSON column from optional linkedin/website strings. */
export function socialLinksFromInput(
  links: MemberSocialLinks | null | undefined
): MemberSocialLinks | null {
  if (links === null) return null
  if (!links) return null
  const linkedin = links.linkedin ? normalizeLinkedInUrl(links.linkedin) : null
  const website = links.website ? normalizeWebsiteUrl(links.website) : null
  if (!linkedin && !website) return null
  return {
    ...(linkedin ? { linkedin } : {}),
    ...(website ? { website } : {}),
  }
}
