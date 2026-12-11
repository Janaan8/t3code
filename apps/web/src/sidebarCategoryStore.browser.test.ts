import { describe, expect, it, vi } from "vite-plus/test";

import { SIDEBAR_CATEGORIES_STORAGE_KEY, useSidebarCategoryStore } from "./sidebarCategoryStore";

function dispatchStorage(key: string, newValue: string | null) {
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
}

describe("sidebar category store across windows", () => {
  it("replaces its state from another window's write without writing back", () => {
    using stack = new DisposableStack();
    const before = useSidebarCategoryStore.getState();
    stack.defer(() => useSidebarCategoryStore.setState(before));
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    stack.defer(() => setItem.mockRestore());

    dispatchStorage(
      SIDEBAR_CATEGORIES_STORAGE_KEY,
      JSON.stringify({
        sidebarCategories: [
          { id: "work", name: "Work", icon: null, subcategories: [] },
          { name: "no id" },
        ],
        sidebarCategoryAssignments: {
          "env:a": { categoryId: "work", subcategoryId: null },
          "env:b": { categoryId: "gone", subcategoryId: null },
        },
        sidebarCategoryPreferred: { categoryId: "work", subcategoryId: null },
      }),
    );

    const state = useSidebarCategoryStore.getState();
    expect(state.sidebarCategories).toEqual([
      { id: "work", name: "Work", icon: null, subcategories: [] },
    ]);
    expect(state.sidebarCategoryAssignments).toEqual({
      "env:a": { categoryId: "work", subcategoryId: null },
    });
    expect(state.sidebarCategoryPreferred).toEqual({ categoryId: "work", subcategoryId: null });
    expect(setItem).not.toHaveBeenCalled();
  });

  it("resets on a cleared or malformed value and ignores other keys", () => {
    using stack = new DisposableStack();
    const before = useSidebarCategoryStore.getState();
    stack.defer(() => useSidebarCategoryStore.setState(before));
    useSidebarCategoryStore.setState({
      sidebarCategories: [{ id: "work", name: "Work", icon: null, subcategories: [] }],
    });

    dispatchStorage("t3code:other", "{}");
    expect(useSidebarCategoryStore.getState().sidebarCategories).toHaveLength(1);

    dispatchStorage(SIDEBAR_CATEGORIES_STORAGE_KEY, "not json");
    expect(useSidebarCategoryStore.getState().sidebarCategories).toEqual([]);
  });
});
