import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import type { SidebarCategory } from "./sidebarCategories";
import {
  parsePersistedSidebarCategoryState,
  persistSidebarCategoryState,
  SIDEBAR_CATEGORIES_STORAGE_KEY,
  setSidebarCategoryConfig,
  type PersistedSidebarCategoryState,
  type SidebarCategoryState,
} from "./sidebarCategoryStore";

function makeState(overrides: Partial<SidebarCategoryState> = {}): SidebarCategoryState {
  return {
    sidebarCategories: [],
    sidebarCategoryAssignments: {},
    sidebarCategoryPreferred: null,
    ...overrides,
  };
}

describe("parsePersistedSidebarCategoryState", () => {
  it("loads missing or malformed data with empty defaults", () => {
    const empty = makeState();
    expect(parsePersistedSidebarCategoryState(undefined)).toEqual(empty);
    expect(parsePersistedSidebarCategoryState("nope")).toEqual(empty);
    expect(parsePersistedSidebarCategoryState([])).toEqual(empty);
    expect(parsePersistedSidebarCategoryState({})).toEqual(empty);
  });

  it("drops malformed categories and dangling assignments on load", () => {
    const parsed = parsePersistedSidebarCategoryState({
      sidebarCategories: [
        {} as SidebarCategory,
        { id: "work", name: "Work", icon: null, subcategories: [{ id: "web", name: "Web" }] },
      ],
      sidebarCategoryAssignments: {
        "env:a": { categoryId: "work", subcategoryId: "web" },
        "env:b": { categoryId: "missing", subcategoryId: null },
      },
      sidebarCategoryPreferred: { categoryId: "gone", subcategoryId: null },
    });

    expect(parsed.sidebarCategories).toEqual([
      { id: "work", name: "Work", icon: null, subcategories: [{ id: "web", name: "Web" }] },
    ]);
    expect(parsed.sidebarCategoryAssignments).toEqual({
      "env:a": { categoryId: "work", subcategoryId: "web" },
    });
    expect(parsed.sidebarCategoryPreferred).toBeNull();
  });
});

describe("setSidebarCategoryConfig", () => {
  const work = {
    id: "work",
    name: "Work",
    icon: null,
    subcategories: [{ id: "web", name: "Web" }],
  };

  it("clears a preferred chip whose category was deleted", () => {
    const state = makeState({
      sidebarCategories: [work],
      sidebarCategoryAssignments: { "env:a": { categoryId: "work", subcategoryId: "web" } },
      sidebarCategoryPreferred: { categoryId: "work", subcategoryId: "web" },
    });

    const next = setSidebarCategoryConfig(state, { categories: [], assignments: {} });

    expect(next.sidebarCategories).toEqual([]);
    expect(next.sidebarCategoryAssignments).toEqual({});
    expect(next.sidebarCategoryPreferred).toBeNull();
  });

  it("keeps a valid preferred chip and returns the same state when nothing changes", () => {
    const state = makeState({
      sidebarCategories: [work],
      sidebarCategoryAssignments: { "env:a": { categoryId: "work", subcategoryId: null } },
      sidebarCategoryPreferred: { categoryId: "work", subcategoryId: "web" },
    });

    const next = setSidebarCategoryConfig(state, {
      categories: [work],
      assignments: { "env:a": { categoryId: "work", subcategoryId: null } },
    });

    expect(next).toBe(state);
  });
});

function createLocalStorageStub(): Storage {
  const store = new Map<string, string>();
  return {
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("sidebar category persistence", () => {
  let localStorageStub: Storage;

  beforeEach(() => {
    localStorageStub = createLocalStorageStub();
    vi.stubGlobal("window", { localStorage: localStorageStub });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips categories, assignments and preferred chip under its own key", () => {
    const state = makeState({
      sidebarCategories: [
        { id: "work", name: "Work", icon: null, subcategories: [{ id: "web", name: "Web" }] },
      ],
      sidebarCategoryAssignments: { "env:a": { categoryId: "work", subcategoryId: "web" } },
      sidebarCategoryPreferred: { categoryId: "work", subcategoryId: "web" },
    });

    persistSidebarCategoryState(state);

    expect(SIDEBAR_CATEGORIES_STORAGE_KEY).toBe("t3code:sidebar-categories:v1");
    const persisted = JSON.parse(
      localStorageStub.getItem(SIDEBAR_CATEGORIES_STORAGE_KEY) ?? "{}",
    ) as PersistedSidebarCategoryState;
    expect(parsePersistedSidebarCategoryState(persisted)).toEqual(state);
  });
});
