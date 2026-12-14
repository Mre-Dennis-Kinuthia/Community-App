import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { resolveUserIdFromSession } from "@/lib/resolve-session-user"

export async function GET(_request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const userId = await resolveUserIdFromSession(session)
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

    const requests = await prisma.correctionRequest.findMany({
      where: {
        memberId: userId,
        status: { in: ["sent", "resubmitted"] },
      },
      orderBy: { requestedAt: "desc" },
      include: {
        case: {
          select: {
            id: true,
            fieldId: true,
            issueCategory: true,
            reason: true,
            status: true,
            currentValue: true,
          },
        },
      },
    })

    return NextResponse.json({ requests })
  } catch (error) {
    console.error("[PROFILE CORRECTIONS API] GET failed:", error)
    return NextResponse.json({ error: "Failed to load profile correction requests" }, { status: 500 })
  }
}
