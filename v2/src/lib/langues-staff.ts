/**
 * Locales proposées au staff — module sans catalogue, sûr côté client.
 */
import { localesDe } from "@/domain/langue";

export const LANGUES_STAFF = localesDe("staff").map((locale) => locale.code);
