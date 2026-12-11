import type { ProjectIconOverride } from "@t3tools/contracts";
import { EnvironmentId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { LayoutGridIcon, Settings2Icon } from "lucide-react";
import { createElement, lazy, Suspense, type ReactElement } from "react";

import { deriveProjectIdentity } from "../../projectIdentity";
import { projectIconColorClassName } from "../../projectIconColors";
import type {
  SidebarCategory,
  SidebarCategorySelection,
  SidebarSubcategory,
} from "../../sidebarCategories";
import { cn } from "~/lib/utils";
import { ProjectFavicon } from "../ProjectFavicon";
import { ProjectMonogram } from "../ProjectMonogram";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import "./SidebarCategoryBar.css";

const ALL_VALUE = "__all__";
const ICON_PROJECT_ENVIRONMENT = EnvironmentId.make("sidebar-category-icon");

type CategoryTarget = { categoryId: string; subcategoryId: string | null };

function NamedMonogram({ name }: { readonly name: string }) {
  const identity = deriveProjectIdentity(name);
  return <ProjectMonogram text={identity.monogram} color={identity.color} className="size-3.5" />;
}

// A saved lucide name that no longer resolves must fall back to the monogram, not the folder icon.
const CategoryLucideIcon = lazy(() =>
  import("../../lib/lucideIconByName").then(({ lucideIconByName }) => ({
    default: function CategoryLucideIcon(props: {
      readonly iconName: string;
      readonly colorClassName: string;
      readonly name: string;
    }) {
      const Icon = lucideIconByName(props.iconName);
      return Icon ? (
        createElement(Icon, { className: cn("size-3.5 shrink-0", props.colorClassName) })
      ) : (
        <NamedMonogram name={props.name} />
      );
    },
  })),
);

export function CategoryIcon({
  icon,
  name,
}: {
  readonly icon: ProjectIconOverride | null;
  readonly name: string;
}) {
  if (icon?.kind === "lucide" && typeof icon.name === "string" && icon.name.length > 0) {
    return (
      <Suspense fallback={<span className="size-3.5 shrink-0" />}>
        <CategoryLucideIcon
          iconName={icon.name}
          colorClassName={projectIconColorClassName(icon.color)}
          name={name}
        />
      </Suspense>
    );
  }
  if (
    (icon?.kind === "emoji" && typeof icon.emoji === "string" && icon.emoji.length > 0) ||
    (icon?.kind === "monogram" && typeof icon.text === "string" && icon.text.length > 0)
  ) {
    return (
      <ProjectFavicon
        project={{
          environmentId: ICON_PROJECT_ENVIRONMENT,
          workspaceRoot: "",
          title: name,
          faviconPath: null,
          projectIcon: icon,
        }}
        className="size-3.5"
      />
    );
  }
  return <NamedMonogram name={name} />;
}

function selectedValue(selection: SidebarCategorySelection): ReadonlyArray<string> {
  if (selection.kind === "all") return [ALL_VALUE];
  if (selection.kind === "category") return [selection.categoryId];
  return [];
}

function Chip({
  value,
  label,
  accessibleName,
  showLabel,
  disabled,
  children,
}: {
  readonly value: string;
  readonly label: string;
  readonly accessibleName: string;
  readonly showLabel: boolean;
  readonly disabled: boolean;
  readonly children?: ReactElement;
}) {
  return (
    <SharedTooltipTrigger
      render={
        <ToggleGroupItem
          value={value}
          size="compact"
          variant="ghost"
          disabled={disabled}
          aria-label={accessibleName}
          className="shrink-0"
        />
      }
      label={accessibleName}
      side="bottom"
      disabled={showLabel}
    >
      <span className={cn("flex", showLabel && "ml-[5px]")}>{children}</span>
      {showLabel ? <span className="max-w-32 truncate">{label}</span> : null}
    </SharedTooltipTrigger>
  );
}

function SubcategoryRow({
  category,
  subcategoryId,
  projectKeysFor,
  onSelect,
}: {
  readonly category: SidebarCategory;
  readonly subcategoryId: string | null;
  readonly projectKeysFor: (
    categoryId: string,
    subcategoryId: string | null,
  ) => ReadonlyArray<string>;
  readonly onSelect: (target: CategoryTarget) => void;
}) {
  const gt = useGT();
  return (
    <div className="[scrollbar-width:none] overflow-x-auto [&::-webkit-scrollbar]:hidden">
      <div role="group" aria-label={gt`Subcategories`} className="flex w-fit gap-0.5">
        <SubcategoryChip
          label={gt`All`}
          accessibleName={gt`All in ${{ name: category.name }}`}
          pressed={subcategoryId === null}
          disabled={projectKeysFor(category.id, null).length === 0}
          onPress={() => onSelect({ categoryId: category.id, subcategoryId: null })}
        />
        {category.subcategories.map((sub: SidebarSubcategory) => (
          <SubcategoryChip
            key={sub.id}
            label={sub.name}
            accessibleName={sub.name}
            pressed={subcategoryId === sub.id}
            disabled={projectKeysFor(category.id, sub.id).length === 0}
            onPress={() => onSelect({ categoryId: category.id, subcategoryId: sub.id })}
          />
        ))}
      </div>
    </div>
  );
}

function SubcategoryChip({
  label,
  accessibleName,
  pressed,
  disabled,
  onPress,
}: {
  readonly label: string;
  readonly accessibleName: string;
  readonly pressed: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={accessibleName}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={pressed ? undefined : onPress}
      className="inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md px-2 text-xs font-normal whitespace-nowrap text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-(--contrast-accent) aria-pressed:text-foreground disabled:pointer-events-none disabled:opacity-64"
    >
      <span className="max-w-32 truncate">{label}</span>
    </button>
  );
}

export function SidebarCategoryBar(props: {
  readonly categories: ReadonlyArray<SidebarCategory>;
  readonly selection: SidebarCategorySelection;
  readonly projectKeysFor: (
    categoryId: string,
    subcategoryId: string | null,
  ) => ReadonlyArray<string>;
  readonly onSelect: (target: CategoryTarget | null) => void;
  readonly onManage: () => void;
}): ReactElement | null {
  const gt = useGT();
  const { categories, selection, projectKeysFor, onSelect, onManage } = props;
  if (categories.length === 0) {
    return (
      <div className="mb-1 flex h-7 items-center pl-0.5">
        <Button type="button" size="compact" variant="ghost-muted" onClick={onManage}>
          <LayoutGridIcon />
          <T>Add categories</T>
        </Button>
      </div>
    );
  }

  const activeCategory =
    selection.kind === "category"
      ? categories.find((category) => category.id === selection.categoryId)
      : undefined;
  const value = selectedValue(selection);

  return (
    <div className="mb-1 flex flex-col gap-1 pl-px">
      <div className="flex items-center gap-1">
        <div
          data-testid="sidebar-category-scroll"
          data-category-scroll-fade=""
          className="[scrollbar-width:none] min-w-0 flex-1 overflow-x-auto [&::-webkit-scrollbar]:hidden"
        >
          <ToggleGroup
            variant="default"
            aria-label={gt`Categories`}
            value={[...value]}
            onValueChange={(next: ReadonlyArray<string>) => {
              const picked = next.find((entry) => !value.includes(entry));
              if (picked === undefined) return;
              onSelect(picked === ALL_VALUE ? null : { categoryId: picked, subcategoryId: null });
            }}
          >
            <Chip
              value={ALL_VALUE}
              label={gt`All`}
              accessibleName={gt`All projects`}
              showLabel={selection.kind === "all"}
              disabled={false}
            >
              <LayoutGridIcon className="text-(--sidebar-icon-color)" />
            </Chip>
            {categories.map((category) => (
              <Chip
                key={category.id}
                value={category.id}
                label={category.name}
                accessibleName={category.name}
                showLabel={activeCategory?.id === category.id}
                disabled={projectKeysFor(category.id, null).length === 0}
              >
                <CategoryIcon icon={category.icon} name={category.name} />
              </Chip>
            ))}
          </ToggleGroup>
        </div>
        <SharedTooltipTrigger
          render={
            <Button
              type="button"
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Manage categories`}
              className="shrink-0"
              onClick={onManage}
            />
          }
          label={gt`Manage categories`}
          side="bottom"
        >
          <Settings2Icon />
        </SharedTooltipTrigger>
      </div>
      {activeCategory && activeCategory.subcategories.length > 0 ? (
        <SubcategoryRow
          category={activeCategory}
          subcategoryId={selection.kind === "category" ? selection.subcategoryId : null}
          projectKeysFor={projectKeysFor}
          onSelect={onSelect}
        />
      ) : null}
    </div>
  );
}
