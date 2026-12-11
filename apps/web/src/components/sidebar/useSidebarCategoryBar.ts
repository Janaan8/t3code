import {
  categoryChipScopeKeys,
  categoryProjectKeys,
  resolveSidebarCategorySelection,
  type SidebarCategory,
  type SidebarCategorySelection,
} from "../../sidebarCategories";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { useUiStateStore } from "../../uiStateStore";

export function useSidebarCategoryBar(input: {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly projectScopeKeys: ReadonlyArray<string>;
  readonly scopeReady: boolean;
  readonly setProjectScopeKeys: (keys: readonly string[]) => void;
  readonly onManage: () => void;
}): {
  readonly categories: ReadonlyArray<SidebarCategory>;
  readonly selection: SidebarCategorySelection;
  readonly projectKeysFor: (
    categoryId: string,
    subcategoryId: string | null,
  ) => ReadonlyArray<string>;
  readonly onSelect: (target: { categoryId: string; subcategoryId: string | null } | null) => void;
  readonly onManage: () => void;
} {
  const { groups, projectScopeKeys, scopeReady, setProjectScopeKeys, onManage } = input;
  const categories = useUiStateStore((store) => store.sidebarCategories);
  const assignments = useUiStateStore((store) => store.sidebarCategoryAssignments);
  const preferred = useUiStateStore((store) => store.sidebarCategoryPreferred);
  const setPreferred = useUiStateStore((store) => store.setSidebarCategoryPreferred);

  const selection = resolveSidebarCategorySelection({
    groups,
    categories,
    assignments,
    projectScopeKeys,
    scopeReady,
    preferred,
  });

  const projectKeysFor = (categoryId: string, subcategoryId: string | null) =>
    categoryProjectKeys({ groups, assignments, categoryId, subcategoryId });

  const onSelect = (target: { categoryId: string; subcategoryId: string | null } | null) => {
    if (target === null) {
      setProjectScopeKeys([]);
      setPreferred(null);
      return;
    }
    const keys = categoryChipScopeKeys({
      groups,
      assignments,
      categoryId: target.categoryId,
      subcategoryId: target.subcategoryId,
    });
    if (keys === null) return;
    setPreferred(target);
    setProjectScopeKeys(keys);
  };

  return { categories, selection, projectKeysFor, onSelect, onManage };
}
