import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import type { SidebarCategory, SidebarCategoryAssignments } from "../../sidebarCategories";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { SidebarCategoryDialog } from "./SidebarCategoryDialog";

function group(projectKey: string, displayName: string, isScratch = false) {
  return { projectKey, displayName, isScratch, archived: false } as SidebarProjectSnapshot;
}

const groups = [group("alpha", "Alpha"), group("beta", "Beta"), group("scratch", "Scratch", true)];

const work: SidebarCategory = {
  id: "work",
  name: "Work",
  icon: null,
  subcategories: [{ id: "web", name: "Web" }],
};
const home: SidebarCategory = { id: "home", name: "Home", icon: null, subcategories: [] };

function setup(options: {
  categories?: ReadonlyArray<SidebarCategory>;
  assignments?: SidebarCategoryAssignments;
}) {
  const onSave = vi.fn();
  const onOpenChange = vi.fn();
  const ui = (
    <SidebarCategoryDialog
      open
      onOpenChange={onOpenChange}
      categories={options.categories ?? []}
      assignments={options.assignments ?? {}}
      groups={groups}
      onSave={onSave}
    />
  );
  return { ui, onSave, onOpenChange };
}

describe("SidebarCategoryDialog", () => {
  it("adds a category with a subcategory and assigns a project", async () => {
    const { ui, onSave } = setup({});
    await using screen = await render(ui);

    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    await userEvent.fill(screen.getByRole("textbox", { name: "Category name" }), "Work");
    await userEvent.click(screen.getByRole("button", { name: "Add subcategory" }));
    await userEvent.fill(screen.getByRole("textbox", { name: "Subcategory name" }), "Web");

    await userEvent.click(screen.getByRole("combobox", { name: "Category for Alpha" }));
    await userEvent.click(screen.getByRole("option", { name: "Work" }));
    await userEvent.click(screen.getByRole("combobox", { name: "Subcategory for Alpha" }));
    await userEvent.click(screen.getByRole("option", { name: "Web" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0]?.[0];
    expect(saved.categories).toHaveLength(1);
    expect(saved.categories[0].name).toBe("Work");
    expect(saved.categories[0].subcategories).toHaveLength(1);
    expect(saved.categories[0].subcategories[0].name).toBe("Web");
    expect(saved.assignments).toEqual({
      alpha: {
        categoryId: saved.categories[0].id,
        subcategoryId: saved.categories[0].subcategories[0].id,
      },
    });
  });

  it("cancel discards edits", async () => {
    const { ui, onSave, onOpenChange } = setup({ categories: [work] });
    await using screen = await render(ui);
    await userEvent.fill(screen.getByRole("textbox", { name: "Category name" }), "Changed");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("deleting a category unassigns its projects", async () => {
    const { ui, onSave } = setup({
      categories: [work, home],
      assignments: {
        alpha: { categoryId: "work", subcategoryId: "web" },
        beta: { categoryId: "home", subcategoryId: null },
      },
    });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("button", { name: "Delete category" }).first());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      categories: [home],
      assignments: { beta: { categoryId: "home", subcategoryId: null } },
    });
  });

  it("deleting a subcategory keeps the project in the category", async () => {
    const { ui, onSave } = setup({
      categories: [work],
      assignments: { alpha: { categoryId: "work", subcategoryId: "web" } },
    });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("button", { name: "Delete subcategory" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      categories: [{ ...work, subcategories: [] }],
      assignments: { alpha: { categoryId: "work", subcategoryId: null } },
    });
  });

  it("reorders categories with move up and move down", async () => {
    const { ui, onSave } = setup({ categories: [work, home] });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("button", { name: "Move category up" }).nth(1));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls[0]?.[0].categories.map((c: SidebarCategory) => c.id)).toEqual([
      "home",
      "work",
    ]);

    onSave.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Move category down" }).first());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls[0]?.[0].categories.map((c: SidebarCategory) => c.id)).toEqual([
      "work",
      "home",
    ]);
  });

  it("keeps a project in its category when its subcategory is saved with an empty name", async () => {
    const { ui, onSave } = setup({
      categories: [work],
      assignments: { alpha: { categoryId: "work", subcategoryId: "web" } },
    });
    await using screen = await render(ui);
    await userEvent.fill(screen.getByRole("textbox", { name: "Subcategory name" }), "");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      categories: [{ ...work, subcategories: [] }],
      assignments: { alpha: { categoryId: "work", subcategoryId: null } },
    });
  });

  it("disables save while a category has no name", async () => {
    const { ui, onSave } = setup({ categories: [home] });
    await using screen = await render(ui);
    await expect.element(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Add category" }));
    await userEvent.fill(screen.getByRole("textbox", { name: "Category name" }).nth(1), "   ");
    await expect.element(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.fill(screen.getByRole("textbox", { name: "Category name" }).nth(1), "Work");
    await expect.element(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("keeps assignments of projects that are not loaded", async () => {
    const { ui, onSave } = setup({
      categories: [work, home],
      assignments: {
        alpha: { categoryId: "home", subcategoryId: null },
        offline: { categoryId: "work", subcategoryId: "web" },
      },
    });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("combobox", { name: "Category for Alpha" }));
    await userEvent.click(screen.getByRole("option", { name: "Work" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      categories: [work, home],
      assignments: {
        alpha: { categoryId: "work", subcategoryId: null },
        offline: { categoryId: "work", subcategoryId: "web" },
      },
    });
  });

  it("does not list the scratch project", async () => {
    const { ui } = setup({ categories: [home] });
    await using screen = await render(ui);
    await expect.element(screen.getByText("Alpha")).toBeVisible();
    await expect.element(screen.getByText("Scratch")).not.toBeInTheDocument();
  });

  it("changing a project's category clears its subcategory", async () => {
    const { ui, onSave } = setup({
      categories: [work, home],
      assignments: { alpha: { categoryId: "work", subcategoryId: "web" } },
    });
    await using screen = await render(ui);
    await userEvent.click(screen.getByRole("combobox", { name: "Category for Alpha" }));
    await userEvent.click(screen.getByRole("option", { name: "Home" }));
    await expect
      .element(screen.getByRole("combobox", { name: "Subcategory for Alpha" }))
      .not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith({
      categories: [work, home],
      assignments: { alpha: { categoryId: "home", subcategoryId: null } },
    });
  });

  it("sets a category icon from the picker and keeps the dialog open", async () => {
    const { ui, onSave, onOpenChange } = setup({ categories: [home] });
    await using screen = await render(ui);
    const trigger = screen.getByRole("button", { name: "Change icon" });
    await userEvent.click(trigger);
    await expect.element(screen.getByText("Choose category icon")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Save icon" }));
    await expect.element(screen.getByText("Choose category icon")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    await expect.element(screen.getByRole("button", { name: "Save" })).toBeVisible();
    await expect.element(trigger).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave.mock.calls[0]?.[0].categories[0].icon).toMatchObject({ kind: "lucide" });
  });
});
