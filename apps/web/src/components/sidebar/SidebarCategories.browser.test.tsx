import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { useSidebarCategoryStore } from "../../sidebarCategoryStore";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { SidebarCategories, SidebarCategoriesView } from "./SidebarCategories";

function group(projectKey: string, displayName: string, isScratch = false) {
  return { projectKey, displayName, isScratch, archived: false } as SidebarProjectSnapshot;
}

const alphaKey = "local:/projects/alpha";
const betaKey = "local:/projects/beta";
const groups = [group(alphaKey, "alpha"), group(betaKey, "beta")];
const work = { id: "work", name: "Work", icon: null, subcategories: [] };

function seed(stack: DisposableStack, categories: ReadonlyArray<typeof work>) {
  const previous = useSidebarCategoryStore.getState();
  stack.defer(() => {
    const state = useSidebarCategoryStore.getState();
    state.setSidebarCategoryConfig({
      categories: previous.sidebarCategories,
      assignments: previous.sidebarCategoryAssignments,
    });
    state.setSidebarCategoryPreferred(previous.sidebarCategoryPreferred);
  });
  const store = useSidebarCategoryStore.getState();
  store.setSidebarCategoryConfig({
    categories,
    assignments:
      categories.length > 0 ? { [alphaKey]: { categoryId: "work", subcategoryId: null } } : {},
  });
  store.setSidebarCategoryPreferred(null);
}

describe("SidebarCategories", () => {
  it("category chip scopes to its projects and remembers the chip", async () => {
    using stack = new DisposableStack();
    seed(stack, [work]);
    const setScope = vi.fn();
    await using screen = await render(
      <SidebarCategoriesView
        groups={groups}
        projectScopeKeys={[]}
        scopeReady
        setProjectScopeKeys={setScope}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Work", exact: true }));

    expect(setScope).toHaveBeenCalledWith([alphaKey]);
    expect(useSidebarCategoryStore.getState().sidebarCategoryPreferred).toEqual({
      categoryId: "work",
      subcategoryId: null,
    });
  });

  it("All restores every project", async () => {
    using stack = new DisposableStack();
    seed(stack, [work]);
    const setScope = vi.fn();
    await using screen = await render(
      <SidebarCategoriesView
        groups={groups}
        projectScopeKeys={[alphaKey]}
        scopeReady
        setProjectScopeKeys={setScope}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "All projects", exact: true }));

    expect(setScope).toHaveBeenCalledWith([]);
    expect(useSidebarCategoryStore.getState().sidebarCategoryPreferred).toBeNull();
  });

  it("scope picked in the project menu leaves no category chip active", async () => {
    using stack = new DisposableStack();
    seed(stack, [work]);
    await using screen = await render(
      <SidebarCategoriesView
        groups={groups}
        projectScopeKeys={[betaKey]}
        scopeReady
        setProjectScopeKeys={vi.fn()}
      />,
    );

    await expect
      .element(screen.getByRole("button", { name: "Work", exact: true }))
      .toHaveAttribute("aria-pressed", "false");
    await expect
      .element(screen.getByRole("button", { name: "All projects", exact: true }))
      .toHaveAttribute("aria-pressed", "false");
  });

  it("only the add-categories button is rendered when no categories exist", async () => {
    using stack = new DisposableStack();
    seed(stack, []);
    await using screen = await render(
      <SidebarCategoriesView
        groups={groups}
        projectScopeKeys={[]}
        scopeReady
        setProjectScopeKeys={vi.fn()}
      />,
    );

    expect(screen.container.querySelectorAll("button")).toHaveLength(1);
    await expect.element(screen.getByRole("button", { name: "Add categories" })).toBeVisible();
    expect(screen.container.querySelector('[aria-label="Categories"]')).toBeNull();
    expect(screen.container.querySelector('[aria-label="Manage categories"]')).toBeNull();
  });

  it("add categories opens the dialog", async () => {
    using stack = new DisposableStack();
    seed(stack, []);
    await using screen = await render(
      <SidebarCategoriesView
        groups={groups}
        projectScopeKeys={[]}
        scopeReady
        setProjectScopeKeys={vi.fn()}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Add categories" }));

    await expect.element(screen.getByRole("button", { name: "Add category" })).toBeVisible();
  });

  it("no category chip is active and clicks are ignored while the scope is not ready", async () => {
    using stack = new DisposableStack();
    seed(stack, [work]);
    const setScope = vi.fn();
    await using screen = await render(
      <SidebarCategoriesView
        groups={groups}
        projectScopeKeys={[alphaKey]}
        scopeReady={false}
        setProjectScopeKeys={setScope}
      />,
    );

    await expect
      .element(screen.getByRole("button", { name: "Work", exact: true }))
      .toHaveAttribute("aria-pressed", "false");
    await expect
      .element(screen.getByRole("button", { name: "All projects", exact: true }))
      .toHaveAttribute("aria-pressed", "false");

    await userEvent.click(screen.getByRole("button", { name: "Work", exact: true }));
    await userEvent.click(screen.getByRole("button", { name: "All projects", exact: true }));

    expect(setScope).not.toHaveBeenCalled();
    expect(useSidebarCategoryStore.getState().sidebarCategoryPreferred).toBeNull();
  });

  it("treats a sidebar without connected environments as not ready", async () => {
    using stack = new DisposableStack();
    seed(stack, [work]);
    const setScope = vi.fn();
    await using screen = await render(
      <SidebarCategories
        groups={groups}
        projectScopeKeys={[alphaKey]}
        setProjectScopeKeys={setScope}
      />,
    );

    await expect
      .element(screen.getByRole("button", { name: "Work", exact: true }))
      .toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "All projects", exact: true }));
    expect(setScope).not.toHaveBeenCalled();
  });
});

describe("SidebarCategoriesView while the sidebar loads", () => {
  it("shows the stored category active once groups and readiness arrive, writing nothing meanwhile", async () => {
    using stack = new DisposableStack();
    seed(stack, [work]);
    const setScope = vi.fn();
    const view = (input: {
      groups: ReadonlyArray<SidebarProjectSnapshot>;
      scopeReady: boolean;
    }) => (
      <SidebarCategoriesView
        groups={input.groups}
        projectScopeKeys={[alphaKey]}
        scopeReady={input.scopeReady}
        setProjectScopeKeys={setScope}
      />
    );
    await using screen = await render(view({ groups: [], scopeReady: false }));
    const workChip = screen.getByRole("button", { name: "Work", exact: true });

    await screen.rerender(view({ groups: [], scopeReady: true }));
    await expect.element(workChip).toHaveAttribute("aria-pressed", "false");
    await screen.rerender(view({ groups: [group(betaKey, "beta")], scopeReady: true }));
    await expect.element(workChip).toHaveAttribute("aria-pressed", "false");
    await screen.rerender(view({ groups, scopeReady: true }));

    await expect.element(workChip).toHaveAttribute("aria-pressed", "true");
    expect(setScope).not.toHaveBeenCalled();
  });
});
