import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import type { SidebarCategory, SidebarCategorySelection } from "../../sidebarCategories";
import { SidebarCategoryBar } from "./SidebarCategoryBar";

const categories: ReadonlyArray<SidebarCategory> = [
  {
    id: "ai",
    name: "AI Heroes",
    icon: { kind: "lucide", name: "layout-grid", color: "blue" },
    subcategories: [
      { id: "clients", name: "Klanten" },
      { id: "internal", name: "Intern" },
    ],
  },
  { id: "jband", name: "J-Band", icon: null, subcategories: [] },
  {
    id: "personal",
    name: "Persoonlijk",
    icon: { kind: "lucide", name: "does-not-exist", color: "red" },
    subcategories: [],
  },
];

function setup(
  selection: SidebarCategorySelection,
  projectKeysFor: (
    categoryId: string,
    subcategoryId: string | null,
  ) => ReadonlyArray<string> = () => ["project"],
) {
  const onSelect = vi.fn();
  const onManage = vi.fn();
  const ui = (
    <SidebarCategoryBar
      categories={categories}
      selection={selection}
      projectKeysFor={projectKeysFor}
      onSelect={onSelect}
      onManage={onManage}
    />
  );
  return { ui, onSelect, onManage };
}

describe("SidebarCategoryBar", () => {
  it("keeps the manage button outside the scrolling chip area", async () => {
    const { ui } = setup({ kind: "all" });
    await using screen = await render(ui);
    const scroller = screen.container.querySelector("[data-testid='sidebar-category-scroll']");
    const manage = screen.container.querySelector("[aria-label='Manage categories']");
    expect(scroller).not.toBeNull();
    expect(manage).not.toBeNull();
    expect(scroller?.contains(manage)).toBe(false);
    expect(scroller?.contains(screen.container.querySelector("[aria-label='J-Band']"))).toBe(true);
  });

  it("offers to add categories when none exist", async () => {
    const onManage = vi.fn();
    await using screen = await render(
      <SidebarCategoryBar
        categories={[]}
        selection={{ kind: "all" }}
        projectKeysFor={() => []}
        onSelect={vi.fn()}
        onManage={onManage}
      />,
    );
    expect(screen.container.querySelectorAll("button")).toHaveLength(1);
    expect(screen.container.querySelector("[aria-label='Categories']")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add categories" }));
    expect(onManage).toHaveBeenCalledOnce();
  });

  it("marks All pressed for the all selection and no chip for custom", async () => {
    const all = setup({ kind: "all" });
    await using screen = await render(all.ui);
    await expect
      .element(screen.getByRole("button", { name: "All projects" }))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(screen.getByRole("button", { name: "J-Band" }))
      .toHaveAttribute("aria-pressed", "false");

    const custom = setup({ kind: "custom" });
    await screen.rerender(custom.ui);
    await expect
      .element(screen.getByRole("button", { name: "All projects" }))
      .toHaveAttribute("aria-pressed", "false");
    expect(screen.container.querySelectorAll("[aria-pressed='true']")).toHaveLength(0);
  });

  it("shows the active category name and its subcategory row", async () => {
    const { ui } = setup({ kind: "category", categoryId: "ai", subcategoryId: null });
    await using screen = await render(ui);
    await expect.element(screen.getByText("AI Heroes")).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Klanten" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Intern" })).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "All in AI Heroes" }))
      .toHaveAttribute("aria-pressed", "true");
    await expect.element(screen.getByText("J-Band")).not.toBeInTheDocument();
  });

  it("calls onSelect with the category, the subcategory, and null for All", async () => {
    const { ui, onSelect } = setup({ kind: "category", categoryId: "ai", subcategoryId: null });
    await using screen = await render(ui);

    await userEvent.click(screen.getByRole("button", { name: "J-Band" }));
    expect(onSelect).toHaveBeenLastCalledWith({ categoryId: "jband", subcategoryId: null });

    await userEvent.click(screen.getByRole("button", { name: "Klanten" }));
    expect(onSelect).toHaveBeenLastCalledWith({ categoryId: "ai", subcategoryId: "clients" });

    await userEvent.click(screen.getByRole("button", { name: "All projects" }));
    expect(onSelect).toHaveBeenLastCalledWith(null);

    const second = setup({ kind: "category", categoryId: "ai", subcategoryId: "clients" });
    await screen.rerender(second.ui);
    await userEvent.click(screen.getByRole("button", { name: "All in AI Heroes" }));
    expect(second.onSelect).toHaveBeenLastCalledWith({ categoryId: "ai", subcategoryId: null });
  });

  it("does not call onSelect when the active chip is clicked", async () => {
    const { ui, onSelect } = setup({
      kind: "category",
      categoryId: "ai",
      subcategoryId: "clients",
    });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("button", { name: "AI Heroes" }));
    await userEvent.click(screen.getByRole("button", { name: "Klanten" }));
    expect(onSelect).not.toHaveBeenCalled();

    const all = setup({ kind: "all" });
    await screen.rerender(all.ui);
    await userEvent.click(screen.getByRole("button", { name: "All projects" }));
    expect(all.onSelect).not.toHaveBeenCalled();
  });

  it("disables a category without projects", async () => {
    const { ui, onSelect } = setup({ kind: "all" }, (categoryId) =>
      categoryId === "jband" ? [] : ["project"],
    );
    await using screen = await render(ui);
    await expect.element(screen.getByRole("button", { name: "J-Band" })).toBeDisabled();
    await expect.element(screen.getByRole("button", { name: "AI Heroes" })).toBeEnabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("opens management from the manage button", async () => {
    const { ui, onManage } = setup({ kind: "all" });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("button", { name: "Manage categories" }));
    expect(onManage).toHaveBeenCalledOnce();
  });

  it("lays out like the search row below it with a thin secondary subcategory row", async () => {
    await using screen = await render(
      <div className="w-72 p-2">
        {setup({ kind: "category", categoryId: "ai", subcategoryId: null }).ui}
        <div data-testid="search" className="flex h-8 items-center gap-2 px-2">
          <svg data-testid="search-icon" className="size-4" />
        </div>
      </div>,
    );
    const left = (element: Element) => element.getBoundingClientRect().left;
    const firstIcon = screen.container.querySelector('[aria-label="All projects"] svg')!;
    const searchIcon = screen.getByTestId("search-icon").element();
    expect(left(firstIcon)).toBeCloseTo(left(searchIcon), 0);
    await screen.rerender(
      <div className="w-72 p-2">
        {setup({ kind: "all" }).ui}
        <div className="flex h-8 items-center gap-2 px-2">
          <svg data-testid="search-icon" className="size-4" />
        </div>
      </div>,
    );
    expect(left(screen.container.querySelector('[aria-label="All projects"] svg')!)).toBeCloseTo(
      left(screen.getByTestId("search-icon").element()),
      0,
    );
    await screen.rerender(
      <div className="w-72 p-2">
        {setup({ kind: "category", categoryId: "ai", subcategoryId: null }).ui}
        <div data-testid="search" className="flex h-8 items-center gap-2 px-2">
          <svg data-testid="search-icon" className="size-4" />
        </div>
      </div>,
    );

    const group = screen.container.querySelector('[aria-label="Categories"]')!;
    const subs = screen.container.querySelector('[aria-label="Subcategories"]')!;
    const search = screen.getByTestId("search").element();
    const subChip = screen.getByRole("button", { name: "Klanten" }).element();
    expect(subChip.getBoundingClientRect().height).toBe(24);
    expect(subs.getBoundingClientRect().top - group.getBoundingClientRect().bottom).toBe(4);
    expect(search.getBoundingClientRect().top - subs.getBoundingClientRect().bottom).toBe(4);
    expect(getComputedStyle(subChip).color).not.toBe(
      getComputedStyle(screen.getByRole("button", { name: "All in AI Heroes" }).element()).color,
    );
  });

  it("aligns the add-categories button with the search icon", async () => {
    await using screen = await render(
      <div className="w-72 p-2">
        <SidebarCategoryBar
          categories={[]}
          selection={{ kind: "all" }}
          projectKeysFor={() => []}
          onSelect={vi.fn()}
          onManage={vi.fn()}
        />
        <div className="flex h-8 items-center gap-2 px-2">
          <svg data-testid="search-icon" className="size-4" />
        </div>
      </div>,
    );
    const icon = screen.container.querySelector("button svg")!;
    expect(icon.getBoundingClientRect().left).toBeCloseTo(
      screen.getByTestId("search-icon").element().getBoundingClientRect().left,
      0,
    );
  });
});
