// Authenticated Employee Photo Delivery Route Handler
// Complies with Indonesian Personal Data Protection (UU PDP).
// Accessible only to authenticated sessions.
// Governing Rule: R-02 (no em dashes)

import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/lib/auth-guard";
import { getPhotoFilePath } from "@/lib/photo-storage";
import { logger } from "@/lib/logger";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { id } = await params;
    if (!id) {
      return new NextResponse("Bad Request", { status: 400 });
    }

    const url = new URL(request.url);
    const sizeParam = url.searchParams.get("size");
    const size: "thumb" | "full" = sizeParam === "full" ? "full" : "thumb";

    const employee = await prisma.employee.findUnique({
      where: { id },
      select: {
        id: true,
        photoPath: true,
        photoUpdatedAt: true,
      },
    });

    if (!employee || !employee.photoPath) {
      return new NextResponse("Photo Not Found", { status: 404 });
    }

    const filePath = getPhotoFilePath(employee.photoPath, size);
    if (!filePath) {
      logger.warn(
        { employeeId: id, photoPath: employee.photoPath, size },
        "Photo metadata exists in database but physical file is missing from storage volume"
      );
      return new NextResponse("Photo File Missing", { status: 404 });
    }

    // Generate ETag based on photoPath, updatedAt, and size
    const updatedEpoch = employee.photoUpdatedAt
      ? employee.photoUpdatedAt.getTime()
      : 0;
    const etag = `W/"${employee.photoPath}-${size}-${updatedEpoch}"`;

    const ifNoneMatch = request.headers.get("if-none-match");
    if (ifNoneMatch === etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          "ETag": etag,
          "Cache-Control": "private, max-age=3600, must-revalidate",
        },
      });
    }

    const fileBuffer = await fs.promises.readFile(filePath);

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": fileBuffer.length.toString(),
        "ETag": etag,
        "Cache-Control": "private, max-age=3600, must-revalidate",
      },
    });
  } catch (err) {
    logger.error({ err }, "Error serving employee photo");
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
