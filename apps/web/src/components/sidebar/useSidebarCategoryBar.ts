import {
  categoryProjectKeys,
  categorySelectAction,
  resolveSidebarCategorySelection,
  type SidebarCategory,
  type SidebarCategorySelection,
} from "../../sidebarCategories";
import { useSidebarCategoryStore } from "../../sidebarCategoryStore";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";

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
  const categories = useSidebarCategoryStore((store) => store.sidebarCategories);
  const assignments = useSidebarCategoryStore((store) => store.sidebarCategoryAssignments);
  const preferred = useSidebarCategoryStore((store) => store.sidebarCategoryPreferred);
  const setPreferred = useSidebarCategoryStore((store) => store.setSidebarCategoryPreferred);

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
    const action = categorySelectAction({ scopeReady, target, groups, assignments });
    if (action.kind === "ignore") return;
    if (action.kind === "clear") {
      setProjectScopeKeys([]);
      setPreferred(null);
      return;
    }
    setPreferred(action.preferred);
    setProjectScopeKeys(action.keys);
  };

  return { categories, selection, projectKeysFor, onSelect, onManage };
}
