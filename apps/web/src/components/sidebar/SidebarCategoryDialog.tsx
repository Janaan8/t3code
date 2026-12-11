import type { ProjectIconOverride } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { lazy, Suspense, useState, type ReactElement } from "react";

import {
  assignableProjectGroups,
  pruneSidebarCategoryAssignments,
  type SidebarCategory,
  type SidebarCategoryAssignment,
  type SidebarCategoryAssignments,
} from "../../sidebarCategories";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { randomUUID } from "~/lib/utils";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { CategoryIcon } from "./SidebarCategoryBar";

const ProjectIconPickerDialog = lazy(() =>
  import("../settings/ProjectIconPickerDialog").then((module) => ({
    default: module.ProjectIconPickerDialog,
  })),
);

const NONE_VALUE = "__none__";

type SavedConfig = {
  categories: SidebarCategory[];
  assignments: Record<string, SidebarCategoryAssignment>;
};

function swapped<T>(items: ReadonlyArray<T>, index: number, target: number): T[] {
  const next = [...items];
  const first = next[index];
  const second = next[target];
  if (first === undefined || second === undefined) return next;
  next[index] = second;
  next[target] = first;
  return next;
}

export function SidebarCategoryDialog(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly categories: ReadonlyArray<SidebarCategory>;
  readonly assignments: SidebarCategoryAssignments;
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly onSave: (next: SavedConfig) => void;
}): ReactElement {
  const { open, onOpenChange, categories, assignments, groups, onSave } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full sm:max-w-4xl">
        {/* The popup mounts per open, so the draft below starts from the saved config each time. */}
        <SidebarCategoryDialogBody
          categories={categories}
          assignments={assignments}
          groups={groups}
          onClose={() => onOpenChange(false)}
          onSave={onSave}
        />
      </DialogPopup>
    </Dialog>
  );
}

function SidebarCategoryDialogBody({
  categories,
  assignments,
  groups,
  onClose,
  onSave,
}: {
  readonly categories: ReadonlyArray<SidebarCategory>;
  readonly assignments: SidebarCategoryAssignments;
  readonly groups: ReadonlyArray<SidebarProjectSnapshot>;
  readonly onClose: () => void;
  readonly onSave: (next: SavedConfig) => void;
}) {
  const gt = useGT();
  const [draft, setDraft] = useState<ReadonlyArray<SidebarCategory>>(categories);
  const [draftAssignments, setDraftAssignments] = useState<SidebarCategoryAssignments>(assignments);
  const [iconCategoryId, setIconCategoryId] = useState<string | null>(null);
  const projects = assignableProjectGroups(groups);
  const iconCategory = draft.find((category) => category.id === iconCategoryId);
  const hasUnnamedCategory = draft.some((category) => category.name.trim().length === 0);

  const updateCategory = (id: string, update: (category: SidebarCategory) => SidebarCategory) =>
    setDraft((current) => current.map((entry) => (entry.id === id ? update(entry) : entry)));

  const moveCategory = (index: number, offset: -1 | 1) =>
    setDraft((current) => swapped(current, index, index + offset));

  const deleteCategory = (id: string) => {
    setDraft((current) => current.filter((entry) => entry.id !== id));
    setDraftAssignments((current) =>
      Object.fromEntries(Object.entries(current).filter(([, entry]) => entry.categoryId !== id)),
    );
  };

  const deleteSubcategory = (categoryId: string, subcategoryId: string) => {
    updateCategory(categoryId, (category) => ({
      ...category,
      subcategories: category.subcategories.filter((sub) => sub.id !== subcategoryId),
    }));
    setDraftAssignments((current) =>
      Object.fromEntries(
        Object.entries(current).map(([key, entry]) => [
          key,
          entry.categoryId === categoryId && entry.subcategoryId === subcategoryId
            ? { categoryId, subcategoryId: null }
            : entry,
        ]),
      ),
    );
  };

  const assign = (projectKey: string, assignment: SidebarCategoryAssignment | null) =>
    setDraftAssignments((current) => {
      const { [projectKey]: _previous, ...rest } = current;
      return assignment ? { ...rest, [projectKey]: assignment } : rest;
    });

  const save = () => {
    const cleaned = draft.flatMap((category) => {
      const name = category.name.trim();
      if (name.length === 0) return [];
      return [
        {
          ...category,
          name,
          subcategories: category.subcategories.flatMap((sub) => {
            const subName = sub.name.trim();
            return subName.length === 0 ? [] : [{ ...sub, name: subName }];
          }),
        },
      ];
    });
    onSave({
      categories: cleaned,
      assignments: pruneSidebarCategoryAssignments({
        assignments: draftAssignments,
        categories: cleaned,
      }),
    });
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>Categories</T>
        </DialogTitle>
        <DialogDescription>
          <T>Group your projects to filter the sidebar from the bar at the top.</T>
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="grid gap-8 md:grid-cols-2">
          <section className="flex min-w-0 flex-col gap-3">
            <h3 className="font-medium text-sm">
              <T>Categories</T>
            </h3>
            {draft.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                <T>No categories yet.</T>
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {draft.map((category, index) => (
                  <li
                    key={category.id}
                    className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-2"
                  >
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="outline"
                        aria-label={gt`Change icon`}
                        onClick={() => setIconCategoryId(category.id)}
                      >
                        <CategoryIcon icon={category.icon} name={category.name} />
                      </Button>
                      <Input
                        size="sm"
                        className="min-w-0 flex-1"
                        aria-label={gt`Category name`}
                        placeholder={gt`Name`}
                        value={category.name}
                        onChange={(event) =>
                          updateCategory(category.id, (entry) => ({
                            ...entry,
                            name: event.target.value,
                          }))
                        }
                      />
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost-muted"
                        aria-label={gt`Move category up`}
                        disabled={index === 0}
                        onClick={() => moveCategory(index, -1)}
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost-muted"
                        aria-label={gt`Move category down`}
                        disabled={index === draft.length - 1}
                        onClick={() => moveCategory(index, 1)}
                      >
                        <ArrowDownIcon />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost-destructive"
                        aria-label={gt`Delete category`}
                        onClick={() => deleteCategory(category.id)}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                    <div className="flex flex-col gap-1.5 pl-9">
                      {category.subcategories.map((sub) => (
                        <div key={sub.id} className="flex items-center gap-1.5">
                          <Input
                            size="sm"
                            className="min-w-0 flex-1"
                            aria-label={gt`Subcategory name`}
                            placeholder={gt`Name`}
                            value={sub.name}
                            onChange={(event) =>
                              updateCategory(category.id, (entry) => ({
                                ...entry,
                                subcategories: entry.subcategories.map((candidate) =>
                                  candidate.id === sub.id
                                    ? { ...candidate, name: event.target.value }
                                    : candidate,
                                ),
                              }))
                            }
                          />
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="ghost-destructive"
                            aria-label={gt`Delete subcategory`}
                            onClick={() => deleteSubcategory(category.id, sub.id)}
                          >
                            <XIcon />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost-muted"
                        className="self-start"
                        onClick={() =>
                          updateCategory(category.id, (entry) => ({
                            ...entry,
                            subcategories: [...entry.subcategories, { id: randomUUID(), name: "" }],
                          }))
                        }
                      >
                        <PlusIcon />
                        <T>Add subcategory</T>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() =>
                setDraft((current) => [
                  ...current,
                  { id: randomUUID(), name: "", icon: null, subcategories: [] },
                ])
              }
            >
              <PlusIcon />
              <T>Add category</T>
            </Button>
          </section>
          <section className="flex min-w-0 flex-col gap-3">
            <h3 className="font-medium text-sm">
              <T>Projects</T>
            </h3>
            <ul className="flex flex-col gap-2">
              {projects.map((project) => {
                const assigned = draftAssignments[project.projectKey];
                const category = draft.find((entry) => entry.id === assigned?.categoryId);
                return (
                  <li
                    key={project.projectKey}
                    className="grid grid-cols-[minmax(0,1fr)_9rem_9rem] items-center gap-2"
                  >
                    <SharedTooltipTrigger
                      render={<span className="min-w-0 truncate text-sm" />}
                      label={project.displayName}
                      side="top"
                    >
                      {project.displayName}
                    </SharedTooltipTrigger>
                    <Select
                      value={category?.id ?? NONE_VALUE}
                      onValueChange={(value) =>
                        assign(
                          project.projectKey,
                          typeof value === "string" && value !== NONE_VALUE
                            ? { categoryId: value, subcategoryId: null }
                            : null,
                        )
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-full min-w-0"
                        aria-label={gt`Category for ${{ project: project.displayName }}`}
                      >
                        <SelectValue>
                          {category ? category.name || gt`Untitled` : gt`None`}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectPopup align="end" alignItemWithTrigger={false}>
                        <SelectItem hideIndicator value={NONE_VALUE}>
                          <T>None</T>
                        </SelectItem>
                        {draft.map((entry) => (
                          <SelectItem hideIndicator key={entry.id} value={entry.id}>
                            {entry.name || gt`Untitled`}
                          </SelectItem>
                        ))}
                      </SelectPopup>
                    </Select>
                    {category && category.subcategories.length > 0 ? (
                      <Select
                        value={assigned?.subcategoryId ?? NONE_VALUE}
                        onValueChange={(value) =>
                          assign(project.projectKey, {
                            categoryId: category.id,
                            subcategoryId:
                              typeof value === "string" && value !== NONE_VALUE ? value : null,
                          })
                        }
                      >
                        <SelectTrigger
                          size="sm"
                          className="w-full min-w-0"
                          aria-label={gt`Subcategory for ${{ project: project.displayName }}`}
                        >
                          <SelectValue>
                            {category.subcategories.find(
                              (sub) => sub.id === assigned?.subcategoryId,
                            )?.name || gt`None`}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectPopup align="end" alignItemWithTrigger={false}>
                          <SelectItem hideIndicator value={NONE_VALUE}>
                            <T>None</T>
                          </SelectItem>
                          {category.subcategories.map((sub) => (
                            <SelectItem hideIndicator key={sub.id} value={sub.id}>
                              {sub.name || gt`Untitled`}
                            </SelectItem>
                          ))}
                        </SelectPopup>
                      </Select>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          <T>Cancel</T>
        </Button>
        <Button type="button" disabled={hasUnnamedCategory} onClick={save}>
          <T>Save</T>
        </Button>
      </DialogFooter>
      {iconCategory ? (
        <Suspense fallback={null}>
          <ProjectIconPickerDialog
            current={iconCategory.icon}
            projectName={iconCategory.name}
            title={gt`Choose category icon`}
            open
            onOpenChange={(next) => {
              if (!next) setIconCategoryId(null);
            }}
            onSelect={(icon: ProjectIconOverride) =>
              updateCategory(iconCategory.id, (entry) => ({ ...entry, icon }))
            }
          />
        </Suspense>
      ) : null}
    </>
  );
}
