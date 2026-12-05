import { z } from "zod";

export const ProviderVersion = z.enum(["1.13.0"]);
export type ProviderVersion = z.infer<typeof ProviderVersion>;

export const PROVIDER_VERSIONS = ProviderVersion.options;
export const DEFAULT_PROVIDER_VERSION: ProviderVersion = "1.13.0";
