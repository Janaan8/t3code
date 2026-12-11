import { useAtomValue } from "@effect/atom-react";
import { lazy, Suspense, useState, type ReactElement } from "react";

import { scopeAfterCategorySave } from "../../sidebarCategories";
import { useSidebarCategoryStore } from "../../sidebarCategoryStore";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { allReachableShellsLiveAtom } from "../../state/shell";
import { SidebarCategoryBar } from "./SidebarCategoryBar";
import { useSidebarCategoryBar } from "./useSidebarCategoryBar";

const SidebarCategoryDialog = lazy(() =>
  import("./SidebarCategoryDialog").then((module) => ({
    default: module.SidebarCategoryDialog,
  })),
);

interface SidebarCategoriesProps {
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly projectScopeKeys: ReadonlyArray<string>;
  readonly setProjectScopeKeys: (keys: readonly string[]) => void;
}

export function SidebarCategories(props: SidebarCategoriesProps): ReactElement {
  // An environment that has settled offline counts as ready; one still connecting does not.
  const scopeReady = useAtomValue(allReachableShellsLiveAtom);
  return <SidebarCategoriesView {...props} scopeReady={scopeReady} />;
}

export function SidebarCategoriesView(
  props: SidebarCategoriesProps & { readonly scopeReady: boolean },
): ReactElement {
  const { groups, projectScopeKeys, scopeReady, setProjectScopeKeys } = props;
  const [dialogOpen, setDialogOpen] = useState(false);
  const assignments = useSidebarCategoryStore((store) => store.sidebarCategoryAssignments);
  const setConfig = useSidebarCategoryStore((store) => store.setSidebarCategoryConfig);
  const bar = useSidebarCategoryBar({
    groups,
    projectScopeKeys,
    scopeReady,
    setProjectScopeKeys,
    onManage: () => setDialogOpen(true),
  });

  return (
    <>
      <SidebarCategoryBar {...bar} />
      {dialogOpen ? (
        <Suspense fallback={null}>
          <SidebarCategoryDialog
            open
            onOpenChange={setDialogOpen}
            categories={bar.categories}
            assignments={assignments}
            groups={groups}
            onSave={(next) => {
              setConfig(next);
              const outcome = scopeAfterCategorySave({
                selection: bar.selection,
                groups,
                categories: next.categories,
                assignments: next.assignments,
              });
              if (outcome.kind === "clear") setProjectScopeKeys([]);
              else if (outcome.kind === "set") setProjectScopeKeys(outcome.keys);
            }}
          />
        </Suspense>
      ) : null}
    </>
  );
}
