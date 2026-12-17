/**
 * Public surface of `shared/ui` — re-exports the shadcn primitives so callers
 * import from `@/shared/ui` rather than reaching into individual files.
 */
export { Avatar, AvatarImage, AvatarFallback } from './avatar.js';
export { Logo, LogoMark, type LogoProps } from './brand/Logo.js';
export { Calendar, type CalendarProps } from './calendar.js';
export { DatePicker, type DatePickerProps } from './date-picker.js';
export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor } from './popover.js';
export { Button, buttonVariants, type ButtonProps } from './button.js';
export { Input, type InputProps } from './input.js';
export { Label, type LabelProps } from './label.js';
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from './card.js';
export { FormField, FormMessage, useZodForm, type FormMessageProps } from './form.js';
export {
  FileUploadField,
  fileSizeText,
  fileTypesText,
  type FileChange,
  type FileUploadFieldProps,
} from './file-upload-field.js';
export { Badge, badgeVariants, type BadgeProps } from './badge.js';
export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from './dialog.js';
export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
} from './dropdown-menu.js';
export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
} from './select.js';
export { Tabs, TabsList, TabsTrigger, TabsContent } from './tabs.js';
export { Separator } from './separator.js';
export { Skeleton } from './skeleton.js';
export {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from './tooltip.js';
export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
} from './sheet.js';
export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInput,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from './sidebar.js';
export { BeltGraphic, type BeltGraphicProps } from './belt-graphic/index.js';
export { BeltBadge, type BeltBadgeProps } from './belt-badge/index.js';
export * from './rich-text/index.js';
export {
  ClassificationMultiSelect,
  type ClassificationMultiSelectProps,
} from './classification-multi-select.js';
export {
  ProgressPill,
  progressStatusLabelKey,
  type ProgressPillProps,
} from './progress-pill.js';
export { ViewToggle, type ListView, type ViewToggleProps } from './view-toggle.js';
export { Progress, type ProgressProps } from './progress.js';
export {
  ResourceAdminListPage,
  type ResourceAdminListPageProps,
} from './resource-admin/index.js';
export { DataList, type DataListColumn, type DataListProps } from './data-list.js';
export { FormActions } from './form-actions.js';
export {
  CatalogueAdminActions,
  CatalogueBadge,
  CatalogueCard,
  CatalogueRow,
  type CatalogueAdminActionsProps,
  type CatalogueEntryProps,
} from './catalogue-entry.js';
