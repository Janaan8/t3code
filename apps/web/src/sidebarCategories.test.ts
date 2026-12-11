import { describe, expect, it } from "vite-plus/test";

import {
  assignableProjectGroups,
  categoryProjectKeys,
  categoryChipScopeKeys,
  pruneSidebarCategoryAssignments,
  scopeAfterCategorySave,
  resolveSidebarCategorySelection,
  sanitizeSidebarCategories,
  sanitizeSidebarCategoryAssignments,
  type SidebarCategory,
} from "./sidebarCategories";
import type { SidebarProjectSnapshot } from "./sidebarProjectGrouping";

function group(
  projectKey: string,
  options: { archived?: boolean; isScratch?: boolean } = {},
): SidebarProjectSnapshot {
  return {
    projectKey,
    archived: options.archived ?? false,
    isScratch: options.isScratch ?? false,
  } as SidebarProjectSnapshot;
}

const categories: SidebarCategory[] = [
  {
    id: "work",
    name: "Work",
    icon: null,
    subcategories: [
      { id: "web", name: "Web" },
      { id: "api", name: "API" },
    ],
  },
  { id: "home", name: "Home", icon: null, subcategories: [] },
];

describe("assignableProjectGroups", () => {
  it("keeps archived groups, drops scratch and keeps order", () => {
    const groups = [group("a"), group("s", { isScratch: true }), group("b", { archived: true })];
    expect(assignableProjectGroups(groups).map((g) => g.projectKey)).toEqual(["a", "b"]);
  });
});

describe("categoryProjectKeys", () => {
  const groups = [
    group("a"),
    group("b", { archived: true }),
    group("c", { isScratch: true }),
    group("d"),
  ];

  it("categoryProjectKeys skips archived, scratch and unknown projects", () => {
    const assignments = {
      a: { categoryId: "work", subcategoryId: null },
      b: { categoryId: "work", subcategoryId: null },
      c: { categoryId: "work", subcategoryId: null },
      gone: { categoryId: "work", subcategoryId: null },
      d: { categoryId: "home", subcategoryId: null },
    };
    expect(
      categoryProjectKeys({ groups, assignments, categoryId: "work", subcategoryId: null }),
    ).toEqual(["a"]);
  });

  it("categoryProjectKeys narrows to a subcategory", () => {
    const assignments = {
      a: { categoryId: "work", subcategoryId: "web" },
      d: { categoryId: "work", subcategoryId: "api" },
    };
    expect(
      categoryProjectKeys({ groups, assignments, categoryId: "work", subcategoryId: "api" }),
    ).toEqual(["d"]);
  });
});

describe("resolveSidebarCategorySelection", () => {
  const groups = [group("a"), group("b"), group("c"), group("x", { archived: true })];
  const assignments = {
    a: { categoryId: "work", subcategoryId: "web" },
    b: { categoryId: "work", subcategoryId: "api" },
    c: { categoryId: "home", subcategoryId: null },
    x: { categoryId: "home", subcategoryId: null },
  };
  const base = { groups, categories, assignments, scopeReady: true, preferred: null };

  it("selection is all for an empty scope", () => {
    expect(resolveSidebarCategorySelection({ ...base, projectScopeKeys: [] })).toEqual({
      kind: "all",
    });
  });

  it("selection is custom while the scope is not ready", () => {
    expect(
      resolveSidebarCategorySelection({ ...base, scopeReady: false, projectScopeKeys: ["a", "b"] }),
    ).toEqual({ kind: "custom" });
  });

  it("selection matches a category regardless of key order", () => {
    expect(resolveSidebarCategorySelection({ ...base, projectScopeKeys: ["b", "a"] })).toEqual({
      kind: "category",
      categoryId: "work",
      subcategoryId: null,
    });
  });

  it("selection matches a subcategory and reports its parent", () => {
    expect(resolveSidebarCategorySelection({ ...base, projectScopeKeys: ["b"] })).toEqual({
      kind: "category",
      categoryId: "work",
      subcategoryId: "api",
    });
  });

  it("selection is custom for a hand-picked scope", () => {
    expect(resolveSidebarCategorySelection({ ...base, projectScopeKeys: ["a", "c"] })).toEqual({
      kind: "custom",
    });
  });

  it("selection never matches a category with only archived projects", () => {
    const onlyArchived = {
      ...base,
      assignments: { x: { categoryId: "home", subcategoryId: null } },
    };
    expect(resolveSidebarCategorySelection({ ...onlyArchived, projectScopeKeys: [] })).toEqual({
      kind: "all",
    });
    expect(resolveSidebarCategorySelection({ ...onlyArchived, projectScopeKeys: ["x"] })).toEqual({
      kind: "custom",
    });
  });

  it("selection prefers the last clicked chip when sets are identical", () => {
    const single = { ...base, assignments: { a: { categoryId: "work", subcategoryId: "web" } } };
    expect(
      resolveSidebarCategorySelection({
        ...single,
        projectScopeKeys: ["a"],
        preferred: { categoryId: "work", subcategoryId: "web" },
      }),
    ).toEqual({ kind: "category", categoryId: "work", subcategoryId: "web" });
  });

  it("selection falls back to the category when sets are identical and nothing is preferred", () => {
    const single = { ...base, assignments: { a: { categoryId: "work", subcategoryId: "web" } } };
    expect(resolveSidebarCategorySelection({ ...single, projectScopeKeys: ["a"] })).toEqual({
      kind: "category",
      categoryId: "work",
      subcategoryId: null,
    });
  });
});

describe("sanitizers", () => {
  it("sanitizers drop malformed categories and dangling assignments", () => {
    expect(sanitizeSidebarCategories("nope")).toEqual([]);
    const sanitized = sanitizeSidebarCategories([
      null,
      { id: "", name: "x" },
      { id: "a", name: "" },
      {
        id: "a",
        name: "A",
        icon: { kind: "emoji", emoji: "x" },
        subcategories: [
          { id: "s", name: "S" },
          { id: "s", name: "dup" },
          { id: 1, name: "bad" },
        ],
      },
      { id: "a", name: "Duplicate" },
      { id: "b", name: "B", icon: { kind: "weird" } },
    ]);
    expect(sanitized.map((c) => c.id)).toEqual(["a", "b"]);
    expect(sanitized[0]?.name).toBe("A");
    expect(sanitized[0]?.icon).toEqual({ kind: "emoji", emoji: "x" });
    expect(sanitized[0]?.subcategories).toEqual([{ id: "s", name: "S" }]);
    expect(sanitized[1]?.icon).toBeNull();
    expect(sanitized[1]?.subcategories).toEqual([]);

    expect(sanitizeSidebarCategoryAssignments(null, categories)).toEqual({});
    expect(
      sanitizeSidebarCategoryAssignments(
        {
          a: { categoryId: "work", subcategoryId: "web" },
          b: { categoryId: "work", subcategoryId: "nope" },
          c: { categoryId: "deleted", subcategoryId: null },
          d: "junk",
        },
        categories,
      ),
    ).toEqual({
      a: { categoryId: "work", subcategoryId: "web" },
      b: { categoryId: "work", subcategoryId: null },
    });
  });
});

describe("pruneSidebarCategoryAssignments", () => {
  it("prune drops assignments for deleted projects and the scratch project", () => {
    const result = pruneSidebarCategoryAssignments({
      categories,
      groups: [group("a"), group("s", { isScratch: true }), group("z", { archived: true })],
      assignments: {
        a: { categoryId: "work", subcategoryId: "web" },
        s: { categoryId: "work", subcategoryId: null },
        z: { categoryId: "home", subcategoryId: null },
        gone: { categoryId: "home", subcategoryId: null },
        bad: { categoryId: "deleted", subcategoryId: null },
      },
    });
    expect(result).toEqual({
      a: { categoryId: "work", subcategoryId: "web" },
      z: { categoryId: "home", subcategoryId: null },
    });
  });
});

describe("categoryChipScopeKeys", () => {
  const groups = [group("a"), group("b")];

  it("returns the category's project keys", () => {
    expect(
      categoryChipScopeKeys({
        groups,
        assignments: { a: { categoryId: "work", subcategoryId: null } },
        categoryId: "work",
        subcategoryId: null,
      }),
    ).toEqual(["a"]);
  });

  it("returns null when there is nothing to scope to", () => {
    expect(
      categoryChipScopeKeys({
        groups,
        assignments: { a: { categoryId: "work", subcategoryId: null } },
        categoryId: "home",
        subcategoryId: null,
      }),
    ).toBeNull();
    expect(
      categoryChipScopeKeys({
        groups: [],
        assignments: { a: { categoryId: "work", subcategoryId: null } },
        categoryId: "work",
        subcategoryId: null,
      }),
    ).toBeNull();
  });
});

describe("scopeAfterCategorySave", () => {
  const groups = [group("a"), group("b"), group("c")];
  const assignments = {
    a: { categoryId: "work", subcategoryId: "web" },
    b: { categoryId: "work", subcategoryId: null },
  };

  it("sets the new project keys when the active category still has projects", () => {
    expect(
      scopeAfterCategorySave({
        selection: { kind: "category", categoryId: "work", subcategoryId: null },
        groups,
        categories,
        assignments: { ...assignments, c: { categoryId: "work", subcategoryId: null } },
      }),
    ).toEqual({ kind: "set", keys: ["a", "b", "c"] });
  });

  it("sets the new project keys for an active subcategory", () => {
    expect(
      scopeAfterCategorySave({
        selection: { kind: "category", categoryId: "work", subcategoryId: "web" },
        groups,
        categories,
        assignments: { ...assignments, c: { categoryId: "work", subcategoryId: "web" } },
      }),
    ).toEqual({ kind: "set", keys: ["a", "c"] });
  });

  it("clears the scope when the category or subcategory is gone or empty", () => {
    expect(
      scopeAfterCategorySave({
        selection: { kind: "category", categoryId: "work", subcategoryId: null },
        groups,
        categories: [categories[1]!],
        assignments: {},
      }),
    ).toEqual({ kind: "clear" });
    expect(
      scopeAfterCategorySave({
        selection: { kind: "category", categoryId: "work", subcategoryId: "web" },
        groups,
        categories,
        assignments: { b: { categoryId: "work", subcategoryId: null } },
      }),
    ).toEqual({ kind: "clear" });
    expect(
      scopeAfterCategorySave({
        selection: { kind: "category", categoryId: "work", subcategoryId: "gone" },
        groups,
        categories,
        assignments,
      }),
    ).toEqual({ kind: "clear" });
  });

  it("leaves an all or custom selection alone", () => {
    for (const selection of [{ kind: "all" }, { kind: "custom" }] as const) {
      expect(scopeAfterCategorySave({ selection, groups, categories, assignments })).toEqual({
        kind: "keep",
      });
    }
  });
});
