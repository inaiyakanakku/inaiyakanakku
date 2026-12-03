import React from 'react';
import { MoreHorizontal, Edit, Trash2, Eye } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { appConfirm } from '@/lib/appDialog';

export interface RowActionItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onClick: () => void | Promise<void>;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
}

export interface RowActionMenuProps {
  onEdit?: () => void | Promise<void>;
  onDelete?: () => void | Promise<void>;
  onView?: () => void | Promise<void>;
  editLabel?: string;
  deleteLabel?: string;
  viewLabel?: string;
  deleteConfirmMessage?: string;
  extraItems?: RowActionItem[];
  align?: 'left' | 'right';
  className?: string;
  buttonClassName?: string;
}

export function RowActionMenu({
  onEdit,
  onDelete,
  onView,
  editLabel = 'Edit',
  deleteLabel = 'Delete',
  viewLabel = 'View Details',
  deleteConfirmMessage,
  extraItems = [],
  align = 'right',
  className = '',
  buttonClassName = '',
}: RowActionMenuProps) {
  const handleDeleteClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (deleteConfirmMessage) {
      if (await appConfirm({ title: 'Please Confirm', message: deleteConfirmMessage })) {
        onDelete?.();
      }
    } else {
      onDelete?.();
    }
  };

  return (
    <div className={`inline-block text-left ${className}`} onClick={(e) => e.stopPropagation()}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={`p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 ${buttonClassName}`}
            title="More actions"
            aria-label="Actions"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align === 'left' ? 'start' : 'end'} className="w-44 z-50">
          {onView && (
            <DropdownMenuItem
              onClick={onView}
              className="text-xs cursor-pointer flex items-center gap-2 font-medium"
            >
              <Eye className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{viewLabel}</span>
            </DropdownMenuItem>
          )}

          {onEdit && (
            <DropdownMenuItem
              onClick={onEdit}
              className="text-xs cursor-pointer flex items-center gap-2 font-medium"
            >
              <Edit className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{editLabel}</span>
            </DropdownMenuItem>
          )}

          {extraItems.map((item) => (
            <React.Fragment key={item.id}>
              {item.divider && <DropdownMenuSeparator />}
              <DropdownMenuItem
                disabled={item.disabled}
                onClick={item.onClick}
                className={`text-xs cursor-pointer flex items-center gap-2 font-medium ${
                  item.danger ? 'text-rose-600 focus:text-rose-600' : ''
                }`}
                danger={item.danger}
              >
                {item.icon}
                <span>{item.label}</span>
              </DropdownMenuItem>
            </React.Fragment>
          ))}

          {onDelete && (
            <>
              {(onView || onEdit || extraItems.length > 0) && <DropdownMenuSeparator />}
              <DropdownMenuItem
                onClick={handleDeleteClick}
                className="text-xs cursor-pointer flex items-center gap-2 text-rose-600 focus:text-rose-600 font-medium"
                danger
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>{deleteLabel}</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
export default RowActionMenu;
