import type { ProjectIconOverride } from "@t3tools/contracts";

import type { SidebarProjectSnapshot } from "./sidebarProjectGrouping";

export interface SidebarSubcategory {
  readonly id: string;
  readonly name: string;
}

export interface SidebarCategory {
  readonly id: string;
  readonly name: string;
  readonly icon: ProjectIconOverride | null;
  readonly subcategories: ReadonlyArray<SidebarSubcategory>;
}

export interface SidebarCategoryAssignment {
  readonly categoryId: string;
  readonly subcategoryId: string | null;
}

export type SidebarCategoryAssignments = Readonly<Record<string, SidebarCategoryAssignment>>;

export type SidebarCategorySelection =
  | { readonly kind: "all" }
  | {
      readonly kind: "category";
      readonly categoryId: string;
      readonly subcategoryId: string | null;
    }
  | { readonly kind: "custom" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function sanitizeIcon(value: unknown): ProjectIconOverride | null {
  if (!isRecord(value)) return null;
  const kind = value.kind;
  if (kind !== "lucide" && kind !== "emoji" && kind !== "monogram") return null;
  return value as ProjectIconOverride;
}

function sanitizeNamedEntries<T extends { id: string; name: string }>(
  value: unknown,
  build: (entry: Record<string, unknown>, id: string, name: string) => T,
): T[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: T[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const id = nonEmptyString(entry.id);
    const name = nonEmptyString(entry.name);
    if (id === null || name === null || seen.has(id)) continue;
    seen.add(id);
    result.push(build(entry, id, name));
  }
  return result;
}

export function sanitizeSidebarCategories(value: unknown): SidebarCategory[] {
  return sanitizeNamedEntries(value, (entry, id, name) => ({
    id,
    name,
    icon: sanitizeIcon(entry.icon),
    subcategories: sanitizeNamedEntries(entry.subcategories, (_sub, subId, subName) => ({
      id: subId,
      name: subName,
    })),
  }));
}

export function sanitizeSidebarCategoryAssignments(
  value: unknown,
  categories: ReadonlyArray<SidebarCategory>,
): Record<string, SidebarCategoryAssignment> {
  if (!isRecord(value)) return {};
  const result: Record<string, SidebarCategoryAssignment> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const category = categories.find((candidate) => candidate.id === entry.categoryId);
    if (!category) continue;
    const subcategoryId =
      typeof entry.subcategoryId === "string" &&
      category.subcategories.some((sub) => sub.id === entry.subcategoryId)
        ? entry.subcategoryId
        : null;
    result[key] = { categoryId: category.id, subcategoryId };
  }
  return result;
}

export function assignableProjectGroups(
  groups: ReadonlyArray<SidebarProjectSnapshot>,
): SidebarProjectSnapshot[] {
  return groups.filter((group) => !group.isScratch);
}

export function categoryProjectKeys(input: {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly assignments: SidebarCategoryAssignments;
  readonly categoryId: string;
  readonly subcategoryId: string | null;
}): string[] {
  return input.groups.flatMap((group) => {
    if (group.archived || group.isScratch) return [];
    const assignment = input.assignments[group.projectKey];
    if (assignment?.categoryId !== input.categoryId) return [];
    if (input.subcategoryId !== null && assignment.subcategoryId !== input.subcategoryId) return [];
    return [group.projectKey];
  });
}

export function categoryChipScopeKeys(input: {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly assignments: SidebarCategoryAssignments;
  readonly categoryId: string;
  readonly subcategoryId: string | null;
}): string[] | null {
  const keys = categoryProjectKeys(input);
  return keys.length === 0 ? null : keys;
}

export type SidebarCategoryScopeAfterSave =
  | { readonly kind: "keep" }
  | { readonly kind: "clear" }
  | { readonly kind: "set"; readonly keys: string[] };

export function scopeAfterCategorySave(input: {
  readonly selection: SidebarCategorySelection;
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly categories: ReadonlyArray<SidebarCategory>;
  readonly assignments: SidebarCategoryAssignments;
}): SidebarCategoryScopeAfterSave {
  const { selection } = input;
  if (selection.kind !== "category") return { kind: "keep" };
  const category = input.categories.find((candidate) => candidate.id === selection.categoryId);
  const subcategoryExists =
    selection.subcategoryId === null ||
    category?.subcategories.some((sub) => sub.id === selection.subcategoryId) === true;
  if (!category || !subcategoryExists) return { kind: "clear" };
  const keys = categoryChipScopeKeys({
    groups: input.groups,
    assignments: input.assignments,
    categoryId: selection.categoryId,
    subcategoryId: selection.subcategoryId,
  });
  return keys === null ? { kind: "clear" } : { kind: "set", keys };
}

function sameSet(keys: ReadonlyArray<string>, scope: ReadonlySet<string>): boolean {
  const unique = new Set(keys);
  if (unique.size === 0 || unique.size !== scope.size) return false;
  for (const key of unique) if (!scope.has(key)) return false;
  return true;
}

export function resolveSidebarCategorySelection(input: {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly categories: ReadonlyArray<SidebarCategory>;
  readonly assignments: SidebarCategoryAssignments;
  readonly projectScopeKeys: ReadonlyArray<string>;
  readonly scopeReady: boolean;
  readonly preferred: { readonly categoryId: string; readonly subcategoryId: string | null } | null;
}): SidebarCategorySelection {
  if (input.projectScopeKeys.length === 0) return { kind: "all" };
  if (!input.scopeReady) return { kind: "custom" };
  const loadedKeys = new Set(input.groups.map((group) => group.projectKey));
  const scope = new Set(input.projectScopeKeys.filter((key) => loadedKeys.has(key)));
  const matches: Array<{ categoryId: string; subcategoryId: string | null }> = [];
  const subMatches: Array<{ categoryId: string; subcategoryId: string | null }> = [];
  for (const category of input.categories) {
    const matchesSet = (subcategoryId: string | null) =>
      sameSet(
        categoryProjectKeys({
          groups: input.groups,
          assignments: input.assignments,
          categoryId: category.id,
          subcategoryId,
        }),
        scope,
      );
    if (matchesSet(null)) matches.push({ categoryId: category.id, subcategoryId: null });
    for (const sub of category.subcategories) {
      if (matchesSet(sub.id)) subMatches.push({ categoryId: category.id, subcategoryId: sub.id });
    }
  }
  const all = [...matches, ...subMatches];
  const chosen =
    all.length === 1
      ? all[0]
      : (all.find(
          (match) =>
            match.categoryId === input.preferred?.categoryId &&
            match.subcategoryId === input.preferred.subcategoryId,
        ) ??
        matches[0] ??
        subMatches[0]);
  return chosen ? { kind: "category", ...chosen } : { kind: "custom" };
}

export function pruneSidebarCategoryAssignments(input: {
  readonly assignments: SidebarCategoryAssignments;
  readonly categories: ReadonlyArray<SidebarCategory>;
}): Record<string, SidebarCategoryAssignment> {
  return sanitizeSidebarCategoryAssignments(input.assignments, input.categories);
}

export type SidebarCategorySelectAction =
  | { readonly kind: "ignore" }
  | { readonly kind: "clear" }
  | {
      readonly kind: "scope";
      readonly keys: string[];
      readonly preferred: { categoryId: string; subcategoryId: string | null };
    };

export function categorySelectAction(input: {
  readonly scopeReady: boolean;
  readonly target: { categoryId: string; subcategoryId: string | null } | null;
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly assignments: SidebarCategoryAssignments;
}): SidebarCategorySelectAction {
  if (!input.scopeReady) return { kind: "ignore" };
  if (input.target === null) return { kind: "clear" };
  const keys = categoryChipScopeKeys({
    groups: input.groups,
    assignments: input.assignments,
    categoryId: input.target.categoryId,
    subcategoryId: input.target.subcategoryId,
  });
  return keys === null ? { kind: "ignore" } : { kind: "scope", keys, preferred: input.target };
}
