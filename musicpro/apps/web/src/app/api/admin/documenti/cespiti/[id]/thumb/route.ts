import { NextResponse } from "next/server";

import { getFixedAssetById } from "@musicpro/database";

import { requireCespitiAccess } from "@/lib/admin/cespiti-auth";
import {
  CespitiThumbDecodeError,
  cespitiPhotoEtag,
  ifNoneMatchSatisfied,
  loadOrCreateCespitiThumb,
} from "@/lib/admin/cespiti-thumbs";

export const maxDuration = 30;

type RouteContext = {
  params: Promise<{ id: string }>;
};

function jpegResponse(jpeg: Buffer, etag: string): NextResponse {
  return new NextResponse(new Uint8Array(jpeg), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=86400",
      ETag: etag,
    },
  });
}

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { success: false, message: "ID mancante" },
      { status: 400 },
    );
  }

  const access = await requireCespitiAccess();
  if (access.error) return access.error;

  const asset = await getFixedAssetById(access.serviceSupabase, id);
  if (!asset || !asset.photoStoragePath) {
    return NextResponse.json(
      { success: false, message: "Cespite non trovato" },
      { status: 404 },
    );
  }

  const etag = cespitiPhotoEtag(asset.photoStoragePath);
  if (ifNoneMatchSatisfied(request.headers.get("if-none-match"), etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        "Cache-Control": "private, max-age=86400",
        ETag: etag,
      },
    });
  }

  try {
    const jpeg = await loadOrCreateCespitiThumb(
      access.serviceSupabase,
      id,
      asset.photoStoragePath,
    );
    return jpegResponse(jpeg, etag);
  } catch (error) {
    if (error instanceof CespitiThumbDecodeError) {
      return NextResponse.json(
        {
          success: false,
          message: "Formato foto non supportato per la miniatura.",
        },
        { status: 415 },
      );
    }
    if (error instanceof Error && error.message === "ORIGINAL_MISSING") {
      return NextResponse.json(
        { success: false, message: "Foto non trovata" },
        { status: 404 },
      );
    }
    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Impossibile generare la miniatura.",
      },
      { status: 500 },
    );
  }
}
