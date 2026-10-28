import React, { useState, useRef, useEffect } from 'react';
import { MoreHorizontal, Edit, Trash2, Eye } from 'lucide-react';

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
  const [isOpen, setIsOpen] = useState(false);
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setShowConfirmDelete(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setShowConfirmDelete(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (deleteConfirmMessage) {
      if (window.confirm(deleteConfirmMessage)) {
        onDelete?.();
        setIsOpen(false);
      }
    } else {
      onDelete?.();
      setIsOpen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`relative inline-block text-left ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
          setShowConfirmDelete(false);
        }}
        className={`p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 ${buttonClassName}`}
        title="More actions"
        aria-label="Actions"
        aria-expanded={isOpen}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {isOpen && (
        <div
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } mt-1 w-44 rounded-xl border border-border bg-card p-1 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100 text-xs space-y-0.5`}
        >
          {/* Optional View Action */}
          {onView && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onView();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-muted font-medium transition-colors cursor-pointer text-left"
            >
              <Eye className="h-3.5 w-3.5 text-muted-foreground" />
              <span>{viewLabel}</span>
            </button>
          )}

          {/* Edit Action */}
          {onEdit && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onEdit();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-foreground hover:bg-muted font-medium transition-colors cursor-pointer text-left"
            >
              <Edit className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>{editLabel}</span>
            </button>
          )}

          {/* Extra customizable items */}
          {extraItems.map((item) => (
            <React.Fragment key={item.id}>
              {item.divider && <div className="h-px bg-border my-1" />}
              <button
                type="button"
                disabled={item.disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsOpen(false);
                  item.onClick();
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg font-medium transition-colors cursor-pointer text-left ${
                  item.disabled
                    ? 'opacity-50 cursor-not-allowed'
                    : item.danger
                    ? 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                    : 'text-foreground hover:bg-muted'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            </React.Fragment>
          ))}

          {/* Delete Action (at bottom with danger style) */}
          {onDelete && (
            <>
              {(onView || onEdit || extraItems.length > 0) && (
                <div className="h-px bg-border my-1" />
              )}
              <button
                type="button"
                onClick={handleDeleteClick}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium transition-colors cursor-pointer text-left"
              >
                <Trash2 className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>{deleteLabel}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export default RowActionMenu;

