import { createClient as createServiceClient } from "@supabase/supabase-js";
import sharp from "sharp";

import type { Database } from "@musicpro/database";

import { CESPITI_STORAGE_BUCKET } from "@/lib/admin/cespiti-auth";

export const CESPITI_THUMB_SIZE = 96;
export const CESPITI_THUMB_JPEG_QUALITY = 72;

type CespitiServiceClient = ReturnType<typeof createServiceClient<Database>>;

export class CespitiThumbDecodeError extends Error {
  constructor(message = "Impossibile decodificare la foto.") {
    super(message);
    this.name = "CespitiThumbDecodeError";
  }
}

export function cespitiThumbStoragePath(assetId: string): string {
  return `thumbs/${assetId}.jpg`;
}

export function cespitiPhotoEtag(photoStoragePath: string): string {
  return `"${photoStoragePath.replace(/"/g, "")}"`;
}

export function ifNoneMatchSatisfied(
  header: string | null,
  etag: string,
): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === "*") return true;
  return trimmed.split(",").some((part) => {
    const token = part.trim();
    if (!token) return false;
    const normalized = token.startsWith("W/") ? token.slice(2).trim() : token;
    return normalized === etag;
  });
}

async function downloadBucketObject(
  serviceSupabase: CespitiServiceClient,
  path: string,
): Promise<Buffer | null> {
  const { data, error } = await serviceSupabase.storage
    .from(CESPITI_STORAGE_BUCKET)
    .download(path);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}

export async function renderCespitiThumbJpeg(original: Buffer): Promise<Buffer> {
  try {
    return await sharp(original)
      .rotate()
      .resize(CESPITI_THUMB_SIZE, CESPITI_THUMB_SIZE, {
        fit: "cover",
        position: "centre",
      })
      .jpeg({ quality: CESPITI_THUMB_JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new CespitiThumbDecodeError();
  }
}

export async function storeCespitiThumb(
  serviceSupabase: CespitiServiceClient,
  assetId: string,
  jpeg: Buffer,
): Promise<void> {
  const { error } = await serviceSupabase.storage
    .from(CESPITI_STORAGE_BUCKET)
    .upload(cespitiThumbStoragePath(assetId), jpeg, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (error) {
    throw new Error(error.message || "Impossibile salvare la miniatura.");
  }
}

export async function tryStoreCespitiThumb(
  serviceSupabase: CespitiServiceClient,
  assetId: string,
  jpeg: Buffer,
): Promise<void> {
  try {
    await storeCespitiThumb(serviceSupabase, assetId, jpeg);
  } catch {
    // Upload cache miss: the caller can still serve the jpeg just generated.
  }
}

export async function removeCespitiThumb(
  serviceSupabase: CespitiServiceClient,
  assetId: string,
): Promise<void> {
  await serviceSupabase.storage
    .from(CESPITI_STORAGE_BUCKET)
    .remove([cespitiThumbStoragePath(assetId)]);
}

export async function generateAndStoreCespitiThumb(
  serviceSupabase: CespitiServiceClient,
  assetId: string,
  original: Buffer,
): Promise<Buffer> {
  const jpeg = await renderCespitiThumbJpeg(original);
  await tryStoreCespitiThumb(serviceSupabase, assetId, jpeg);
  return jpeg;
}

export async function loadOrCreateCespitiThumb(
  serviceSupabase: CespitiServiceClient,
  assetId: string,
  photoStoragePath: string,
): Promise<Buffer> {
  const cached = await downloadBucketObject(
    serviceSupabase,
    cespitiThumbStoragePath(assetId),
  );
  if (cached && cached.length > 0) return cached;

  const original = await downloadBucketObject(serviceSupabase, photoStoragePath);
  if (!original || original.length === 0) {
    throw new Error("ORIGINAL_MISSING");
  }

  return generateAndStoreCespitiThumb(serviceSupabase, assetId, original);
}
