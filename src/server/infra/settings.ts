import "server-only";
import { SETTINGS, type SettingKey, type SettingValue } from "@/lib/schemas/settings";
import { db, type Tx } from "./db";
import { log } from "./logger";

/** Typed settings: code defaults merged with the DB override (validated by zod). */
export async function getSetting<K extends SettingKey>(
  key: K,
  client: Tx | typeof db = db,
): Promise<SettingValue<K>> {
  const row = await client.setting.findUnique({ where: { key } });
  const schema = SETTINGS[key];
  const parsed = schema.safeParse(row?.value ?? {});
  if (parsed.success) return parsed.data as SettingValue<K>;
  log.warn("settings.invalid", { key });
  return schema.parse({}) as SettingValue<K>;
}

export async function setSetting<K extends SettingKey>(
  client: Tx | typeof db,
  key: K,
  value: SettingValue<K>,
  userId?: string,
): Promise<void> {
  const v = SETTINGS[key].parse(value) as object;
  await client.setting.upsert({
    where: { key },
    create: { key, value: v, updatedById: userId ?? null },
    update: { value: v, updatedById: userId ?? null },
  });
}

export function defaultSetting<K extends SettingKey>(key: K): SettingValue<K> {
  return SETTINGS[key].parse({}) as SettingValue<K>;
}
