import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { resolveUserIdFromSession } from "@/lib/resolve-session-user"
import {
  parseMemberSocialLinks,
  socialLinksFromInput,
  validateLinkedInUrl,
} from "@/lib/member-social-links"

const submitSchema = z.object({
  responseType: z.enum(["submitted", "confirmed", "removed", "contact_admin"]),
  value: z.string().max(5000).optional().nullable(),
})

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const userId = await resolveUserIdFromSession(session)
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const { id } = await params
    const body = submitSchema.parse(await request.json())
    const correctionRequest = await prisma.correctionRequest.findFirst({
      where: { id, memberId: userId },
      include: { case: true },
    })
    if (!correctionRequest) {
      return NextResponse.json({ error: "Correction request not found" }, { status: 404 })
    }

    let normalizedValue: string | null = null
    if (body.responseType === "submitted") {
      if (!body.value?.trim()) {
        return NextResponse.json({ error: "Enter a corrected value." }, { status: 400 })
      }
      if (correctionRequest.case.fieldId === "linkedin") {
        const validation = validateLinkedInUrl(body.value)
        if (!validation.valid) {
          return NextResponse.json(
            { error: validation.reason || "Enter a valid LinkedIn profile URL." },
            { status: 400 }
          )
        }
        normalizedValue = validation.normalizedUrl
      } else {
        normalizedValue = body.value.trim()
      }
    }

    if (body.responseType === "submitted" && correctionRequest.case.fieldId === "linkedin") {
      const profile = await prisma.memberProfile.findUnique({
        where: { userId },
        select: { socialLinks: true },
      })
      const existingLinks = parseMemberSocialLinks(profile?.socialLinks)
      const socialLinks = socialLinksFromInput({
        ...existingLinks,
        linkedin: normalizedValue || undefined,
      })
      await prisma.memberProfile.update({
        where: { userId },
        data: { socialLinks },
      })
    }

    if (body.responseType === "removed" && correctionRequest.case.fieldId === "linkedin") {
      const profile = await prisma.memberProfile.findUnique({
        where: { userId },
        select: { socialLinks: true },
      })
      const existingLinks = parseMemberSocialLinks(profile?.socialLinks)
      const socialLinks = socialLinksFromInput({
        ...existingLinks,
        linkedin: undefined,
      })
      await prisma.memberProfile.update({
        where: { userId },
        data: { socialLinks },
      })
    }

    const formatOnly = correctionRequest.case.issueCategory === "linkedin_format"
    const canAutoResolve =
      formatOnly &&
      (body.responseType === "submitted" || body.responseType === "removed")

    await prisma.$transaction([
      prisma.correctionRequest.update({
        where: { id },
        data: {
          status: "responded",
          responseType: body.responseType,
          submittedValue: normalizedValue ?? body.value,
          respondedAt: new Date(),
        },
      }),
      prisma.moderationCase.update({
        where: { id: correctionRequest.caseId },
        data: {
          status: canAutoResolve ? "resolved" : "resubmitted",
          currentValue: normalizedValue ?? correctionRequest.case.currentValue,
          resolvedAt: canAutoResolve ? new Date() : null,
          openCaseKey: canAutoResolve ? null : correctionRequest.case.openCaseKey,
          resolutionReason: canAutoResolve ? "Member submitted a valid correction." : null,
        },
      }),
    ])

    return NextResponse.json({
      message: canAutoResolve
        ? "Your profile correction has been saved."
        : "Your response has been sent for administrator review.",
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid correction response", details: error.errors }, { status: 400 })
    }
    console.error("[PROFILE CORRECTIONS API] POST failed:", error)
    return NextResponse.json({ error: "Failed to submit profile correction" }, { status: 500 })
  }
}
