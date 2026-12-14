import { describe, expect, it } from "vitest"
import { validateLinkedInUrl } from "@/lib/member-social-links"

describe("LinkedIn URL validation", () => {
  it.each([
    ["https://www.linkedin.com/in/peris-wambugu-73020b163/", "https://www.linkedin.com/in/peris-wambugu-73020b163"],
    ["linkedin.com/in/peris-wambugu-73020b163", "https://www.linkedin.com/in/peris-wambugu-73020b163"],
    ["https://m.linkedin.com/in/example-123/?trk=guest", "https://www.linkedin.com/in/example-123"],
    ["  HTTPS://WWW.LINKEDIN.COM/IN/example-123/  ", "https://www.linkedin.com/in/example-123"],
  ])("normalizes %s", (input, expected) => {
    const result = validateLinkedInUrl(input)
    expect(result.valid).toBe(true)
    expect(result.normalizedUrl).toBe(expected)
  })

  it.each([
    "https://www.linkedin.com/feed",
    "https://www.linkedin.com/",
    "https://www.linkedin.com/company/example",
    "https://www.linkedin.com/jobs",
    "https://www.linkedin.com/search/results",
    "linkedin.com/in/peris%20wambugu",
    "https://linkedin.com.evil.example/in/example",
    "javascript://linkedin.com/in/example",
    "https://user:password@linkedin.com/in/example",
  ])("rejects %s", (input) => {
    expect(validateLinkedInUrl(input).valid).toBe(false)
  })

  it("automatically removes encoded leading whitespace", () => {
    const result = validateLinkedInUrl(
      "https://www.linkedin.com/in/%20joyliz-liyai-79007442a"
    )
    expect(result.valid).toBe(true)
    expect(result.corrected).toBe(true)
    expect(result.normalizedUrl).toBe(
      "https://www.linkedin.com/in/joyliz-liyai-79007442a"
    )
  })

  it("does not guess an internal space", () => {
    const result = validateLinkedInUrl("linkedin.com/in/peris%20wambugu")
    expect(result.valid).toBe(false)
    expect(result.reason).toMatch(/whitespace/i)
  })

  it("marks malformed encoding invalid", () => {
    expect(validateLinkedInUrl("https://www.linkedin.com/in/example%ZZ").valid).toBe(false)
  })
})
