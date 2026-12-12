import { SERVER_LANGUAGES, type ServerLanguageOption } from "./data/server-languages";

export { SERVER_LANGUAGES, type ServerLanguageOption };

export const SERVER_REGIONS = Object.freeze([
  { value: "na-east", label: "NA East" },
  { value: "na-central", label: "NA Central" },
  { value: "na-west", label: "NA West" },
  { value: "south-america", label: "South America" },
  { value: "eu-north", label: "EU North" },
  { value: "eu-central", label: "EU Central" },
  { value: "eu-west", label: "EU West" },
  { value: "eu-east", label: "EU East" },
  { value: "middle-east", label: "Middle East" },
  { value: "africa", label: "Africa" },
  { value: "asia-east", label: "Asia East" },
  { value: "asia-south", label: "Asia South" },
  { value: "asia-southeast", label: "Asia Southeast" },
  { value: "asia-central", label: "Asia Central" },
  { value: "oceania", label: "Oceania" }
]);

export const SERVER_SORT_OPTIONS = Object.freeze([
  { value: "newest", label: "Newest" },
  { value: "players", label: "Most players" },
  { value: "name", label: "Name (A-Z)" }
]);

export function serverSortLabel(value: string): string {
  return SERVER_SORT_OPTIONS.find((option) => option.value === value)?.label ?? "Newest";
}

export const SERVER_LANGUAGE_LIMIT = 10;
export const SERVER_SEARCH_MAX_LENGTH = 80;

const SERVER_LANGUAGE_BY_CODE = new Map(SERVER_LANGUAGES.map((entry) => [entry.value, entry]));

export function normalizeServerLanguageFilter(value: string | null): string {
  const code = value?.trim().toLowerCase() ?? "";

  return SERVER_LANGUAGE_BY_CODE.has(code) ? code : "";
}

export function serverLanguageLabel(value: string): string {
  return SERVER_LANGUAGE_BY_CODE.get(value)?.label ?? value;
}

export function serverLanguagesLabel(languages: readonly string[]): string {
  return languages.map(serverLanguageLabel).join(", ");
}

export function comparableListingCodes(values: readonly string[]): string {
  return JSON.stringify([...new Set(values)].sort());
}

export function serverRegionLabel(value: string): string {
  return SERVER_REGIONS.find((region) => region.value === value)?.label ?? value;
}

export function serverRegionsLabel(regions: readonly string[]): string {
  return regions.map(serverRegionLabel).join(", ");
}

export function normalizeServerRegionFilter(value: string | null): string {
  const region = value?.trim().toLowerCase();

  return SERVER_REGIONS.find(({ value }) => value === region)?.value ?? "";
}

export function asciiLowerCase(value: string): string {
  return value.replace(/[A-Z]/g, (character) => character.toLowerCase());
}

export function normalizeServerSearchQuery(value: string | null): string {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .replace(/[\u0000-\u001f\u007f-\u009f]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SERVER_SEARCH_MAX_LENGTH)
    .trim();
}
