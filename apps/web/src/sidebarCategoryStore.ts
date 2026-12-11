import { create } from "zustand";

import {
  sanitizeSidebarCategories,
  sanitizeSidebarCategoryAssignments,
  type SidebarCategory,
  type SidebarCategoryAssignment,
  type SidebarCategoryAssignments,
} from "./sidebarCategories";

export const SIDEBAR_CATEGORIES_STORAGE_KEY = "t3code:sidebar-categories:v1";

export interface SidebarCategoryPreferred {
  categoryId: string;
  subcategoryId: string | null;
}

export interface SidebarCategoryState {
  sidebarCategories: SidebarCategory[];
  sidebarCategoryAssignments: Record<string, SidebarCategoryAssignment>;
  sidebarCategoryPreferred: SidebarCategoryPreferred | null;
}

export interface PersistedSidebarCategoryState {
  sidebarCategories?: SidebarCategory[];
  sidebarCategoryAssignments?: Record<string, SidebarCategoryAssignment>;
  sidebarCategoryPreferred?: SidebarCategoryPreferred | null;
}

const initialState: SidebarCategoryState = {
  sidebarCategories: [],
  sidebarCategoryAssignments: {},
  sidebarCategoryPreferred: null,
};

function sanitizeCategoryPreferred(
  value: unknown,
  categories: ReadonlyArray<SidebarCategory>,
): SidebarCategoryPreferred | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const { categoryId, subcategoryId } = value as Record<string, unknown>;
  const category = categories.find((candidate) => candidate.id === categoryId);
  if (!category) {
    return null;
  }
  if (subcategoryId === null || subcategoryId === undefined) {
    return { categoryId: category.id, subcategoryId: null };
  }
  return category.subcategories.some((sub) => sub.id === subcategoryId)
    ? { categoryId: category.id, subcategoryId: subcategoryId as string }
    : null;
}

export function parsePersistedSidebarCategoryState(value: unknown): SidebarCategoryState {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return initialState;
  }
  const parsed = value as PersistedSidebarCategoryState;
  const sidebarCategories = sanitizeSidebarCategories(parsed.sidebarCategories);
  return {
    sidebarCategories,
    sidebarCategoryAssignments: sanitizeSidebarCategoryAssignments(
      parsed.sidebarCategoryAssignments,
      sidebarCategories,
    ),
    sidebarCategoryPreferred: sanitizeCategoryPreferred(
      parsed.sidebarCategoryPreferred,
      sidebarCategories,
    ),
  };
}

function readPersistedState(): SidebarCategoryState {
  if (typeof window === "undefined") {
    return initialState;
  }
  try {
    const raw = window.localStorage.getItem(SIDEBAR_CATEGORIES_STORAGE_KEY);
    return raw ? parsePersistedSidebarCategoryState(JSON.parse(raw)) : initialState;
  } catch {
    return initialState;
  }
}

export function persistSidebarCategoryState(state: SidebarCategoryState): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      SIDEBAR_CATEGORIES_STORAGE_KEY,
      JSON.stringify({
        sidebarCategories: state.sidebarCategories,
        sidebarCategoryAssignments: state.sidebarCategoryAssignments,
        sidebarCategoryPreferred: state.sidebarCategoryPreferred,
      } satisfies PersistedSidebarCategoryState),
    );
  } catch {}
}

export function setSidebarCategoryConfig<T extends SidebarCategoryState>(
  state: T,
  input: {
    categories: ReadonlyArray<SidebarCategory>;
    assignments: SidebarCategoryAssignments;
  },
): T {
  const categories = sanitizeSidebarCategories(input.categories);
  const assignments = sanitizeSidebarCategoryAssignments(input.assignments, categories);
  const preferred = sanitizeCategoryPreferred(state.sidebarCategoryPreferred, categories);
  if (
    JSON.stringify(categories) === JSON.stringify(state.sidebarCategories) &&
    JSON.stringify(assignments) === JSON.stringify(state.sidebarCategoryAssignments) &&
    JSON.stringify(preferred) === JSON.stringify(state.sidebarCategoryPreferred)
  ) {
    return state;
  }
  return {
    ...state,
    sidebarCategories: categories,
    sidebarCategoryAssignments: assignments,
    sidebarCategoryPreferred: preferred,
  };
}

function setSidebarCategoryPreferred<T extends SidebarCategoryState>(
  state: T,
  value: SidebarCategoryPreferred | null,
): T {
  const preferred = sanitizeCategoryPreferred(value, state.sidebarCategories);
  if (
    preferred?.categoryId === state.sidebarCategoryPreferred?.categoryId &&
    preferred?.subcategoryId === state.sidebarCategoryPreferred?.subcategoryId
  ) {
    return state;
  }
  return { ...state, sidebarCategoryPreferred: preferred };
}

interface SidebarCategoryStore extends SidebarCategoryState {
  setSidebarCategoryConfig: (input: {
    categories: ReadonlyArray<SidebarCategory>;
    assignments: SidebarCategoryAssignments;
  }) => void;
  setSidebarCategoryPreferred: (value: SidebarCategoryPreferred | null) => void;
}

export const useSidebarCategoryStore = create<SidebarCategoryStore>((set) => ({
  ...readPersistedState(),
  setSidebarCategoryConfig: (input) => set((state) => setSidebarCategoryConfig(state, input)),
  setSidebarCategoryPreferred: (value) => set((state) => setSidebarCategoryPreferred(state, value)),
}));

let applyingExternalChange = false;

useSidebarCategoryStore.subscribe((state, previous) => {
  if (
    !applyingExternalChange &&
    (state.sidebarCategories !== previous.sidebarCategories ||
      state.sidebarCategoryAssignments !== previous.sidebarCategoryAssignments ||
      state.sidebarCategoryPreferred !== previous.sidebarCategoryPreferred)
  ) {
    persistSidebarCategoryState(state);
  }
});

if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (event) => {
    if (event.key !== SIDEBAR_CATEGORIES_STORAGE_KEY) return;
    let next: SidebarCategoryState = initialState;
    try {
      if (event.newValue) next = parsePersistedSidebarCategoryState(JSON.parse(event.newValue));
    } catch {}
    applyingExternalChange = true;
    try {
      useSidebarCategoryStore.setState(next);
    } finally {
      applyingExternalChange = false;
    }
  });
}
