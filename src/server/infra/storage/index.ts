import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "../env";
import { isDemo } from "../demo";

/**
 * Storage adapter: Supabase Storage (private bucket for encrypted patient files,
 * public bucket for site media) or local disk under ./.storage in development.
 * Keys are always server-generated ("uploads/<uuid>.bin"), never user file names.
 */
export interface Storage {
  putPrivate(key: string, data: Uint8Array): Promise<void>;
  getPrivate(key: string): Promise<Buffer>;
  deletePrivate(key: string): Promise<void>;
  putPublic(key: string, data: Uint8Array, contentType: string): Promise<string>;
}

// CLIENT DEMO: on Vercel only /tmp is writable, so demo uploads live there (reset on cold start).
const ROOT =
  isDemo() && process.env.VERCEL ? "/tmp/royal-medics-demo-storage" : join(process.cwd(), ".storage");
function safePath(area: "private" | "public", key: string): string {
  if (!/^[a-z0-9/_-]+(\.[a-z0-9]+)?$/i.test(key) || key.includes(".."))
    throw new Error("Invalid storage key");
  const p = normalize(join(ROOT, area, key));
  if (!p.startsWith(join(ROOT, area) + sep)) throw new Error("Invalid storage key");
  return p;
}

const localDisk: Storage = {
  async putPrivate(key, data) {
    const p = safePath("private", key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, data);
  },
  getPrivate: (key) => readFile(safePath("private", key)),
  async deletePrivate(key) {
    await rm(safePath("private", key), { force: true });
  },
  async putPublic(key, data) {
    const p = safePath("public", key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, data);
    return `/media/${key}`;
  },
};

function supabaseStorage(client: Pick<SupabaseClient, "storage">): Storage {
  const e = env();
  const priv = () => client.storage.from(e.SUPABASE_PRIVATE_BUCKET);
  const pub = () => client.storage.from(e.SUPABASE_PUBLIC_BUCKET);
  return {
    async putPrivate(key, data) {
      const { error } = await priv().upload(key, data, {
        contentType: "application/octet-stream",
        upsert: false,
      });
      if (error) throw new Error(`storage upload failed: ${error.message}`);
    },
    async getPrivate(key) {
      const { data, error } = await priv().download(key);
      if (error || !data) throw new Error(`storage download failed: ${error?.message ?? "empty"}`);
      return Buffer.from(await data.arrayBuffer());
    },
    async deletePrivate(key) {
      await priv().remove([key]);
    },
    async putPublic(key, data, contentType) {
      const { error } = await pub().upload(key, data, {
        contentType,
        upsert: true,
        cacheControl: "31536000",
      });
      if (error) throw new Error(`storage upload failed: ${error.message}`);
      return pub().getPublicUrl(key).data.publicUrl;
    },
  };
}

let instance: Storage | undefined;
export function storage(): Storage {
  if (instance) return instance;
  const e = env();
  instance =
    !isDemo() && e.SUPABASE_URL && e.SUPABASE_SECRET_KEY
      ? supabaseStorage(
          createClient(e.SUPABASE_URL, e.SUPABASE_SECRET_KEY, {
            auth: { persistSession: false, autoRefreshToken: false },
          }),
        )
      : localDisk;
  return instance;
}

export const localPublicPath = (key: string) => safePath("public", key);
