import React, { useState, useEffect } from 'react';
import { Plus, Trash2, MapPin, Sparkles, Check } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { lookupPincode } from '@/lib/pincode';

export interface AddressData {
  line1: string;
  line2: string;
  line3?: string;
  line4?: string;
  line5?: string;
  pincode: string;
  city: string;
  state: string;
}

export interface AddressFieldsGroupProps {
  title: string;
  icon?: React.ReactNode;
  value: AddressData;
  onChange: (value: AddressData) => void;
  required?: boolean;
  disabled?: boolean;
  subtitle?: string;
}

/**
 * Utility to format AddressData into a standardized multi-line / comma-separated string
 */
export function formatAddressToString(addr: AddressData): string {
  const lines = [
    addr.line1?.trim(),
    addr.line2?.trim(),
    addr.line3?.trim(),
    addr.line4?.trim(),
    addr.line5?.trim(),
  ].filter(Boolean);

  const cityStatePin = [
    addr.city?.trim(),
    addr.state?.trim(),
    addr.pincode?.trim() ? `- ${addr.pincode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (cityStatePin) lines.push(cityStatePin);
  return lines.join(', ');
}

export const AddressFieldsGroup: React.FC<AddressFieldsGroupProps> = ({
  title,
  icon,
  value,
  onChange,
  required = false,
  disabled = false,
  subtitle,
}) => {
  // Determine initial visible lines based on presence of values in lines 3, 4, 5
  const getInitialLineCount = () => {
    if (value.line5?.trim()) return 5;
    if (value.line4?.trim()) return 4;
    if (value.line3?.trim()) return 3;
    return 2;
  };

  const [visibleLines, setVisibleLines] = useState<number>(getInitialLineCount);
  const [isLookingUp, setIsLookingUp] = useState<boolean>(false);
  const [autoFilledNotice, setAutoFilledNotice] = useState<string | null>(null);

  // Sync visibleLines if external value introduces line 3, 4, or 5
  useEffect(() => {
    if (value.line5?.trim() && visibleLines < 5) setVisibleLines(5);
    else if (value.line4?.trim() && visibleLines < 4) setVisibleLines(4);
    else if (value.line3?.trim() && visibleLines < 3) setVisibleLines(3);
  }, [value.line3, value.line4, value.line5]);

  const handleFieldChange = (field: keyof AddressData, val: string) => {
    const updated: AddressData = {
      ...value,
      [field]: val,
    };
    onChange(updated);
  };

  // Pincode change handler with automatic city/state resolution
  const handlePincodeChange = async (pincodeVal: string) => {
    const numericPincode = pincodeVal.replace(/[^0-9]/g, '').slice(0, 6);
    const updated: AddressData = {
      ...value,
      pincode: numericPincode,
    };
    onChange(updated);

    // If 6 digits reached, lookup city and state
    if (numericPincode.length === 6) {
      setIsLookingUp(true);
      setAutoFilledNotice(null);
      try {
        const info = await lookupPincode(numericPincode);
        if (info) {
          onChange({
            ...updated,
            city: info.city || updated.city,
            state: info.state || updated.state,
          });
          setAutoFilledNotice(`Auto-populated from PIN ${numericPincode} (${info.city ? `${info.city}, ` : ''}${info.state})`);
          setTimeout(() => setAutoFilledNotice(null), 4000);
        }
      } catch (_e) {
        // Safe fallback
      } finally {
        setIsLookingUp(false);
      }
    }
  };

  const handleAddLine = () => {
    if (visibleLines < 5) {
      setVisibleLines(visibleLines + 1);
    }
  };

  const handleRemoveLine = (lineNumber: 3 | 4 | 5) => {
    const updated = { ...value };
    if (lineNumber === 5) {
      updated.line5 = '';
      setVisibleLines(4);
    } else if (lineNumber === 4) {
      updated.line4 = updated.line5 || '';
      updated.line5 = '';
      setVisibleLines(Math.max(2, visibleLines - 1));
    } else if (lineNumber === 3) {
      updated.line3 = updated.line4 || '';
      updated.line4 = updated.line5 || '';
      updated.line5 = '';
      setVisibleLines(Math.max(2, visibleLines - 1));
    }
    onChange(updated);
  };

  return (
    <div className="space-y-3.5 bg-slate-50/60 dark:bg-muted/30 border border-slate-200 dark:border-border rounded-xl p-4 transition-all">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-border/60 pb-2.5">
        <div className="flex items-center gap-2">
          {icon || <MapPin className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />}
          <div>
            <h4 className="font-bold text-xs text-foreground flex items-center gap-1.5">
              <span>{title}</span>
              {required && <span className="text-rose-500">*</span>}
            </h4>
            {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>

        {autoFilledNotice && (
          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700 px-2 py-0.5 rounded-full flex items-center gap-1 animate-in fade-in">
            <Check className="h-3 w-3" />
            <span>{autoFilledNotice}</span>
          </span>
        )}
      </div>

      {/* Address Lines Container */}
      <div className="space-y-2.5">
        {/* Address Line 1 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground">
              Address Line 1 {required && <span className="text-rose-500">*</span>}
            </label>
            <span className="text-[10px] text-muted-foreground">Door No, Building, Suite, Floor</span>
          </div>
          <Input
            required={required}
            disabled={disabled}
            placeholder="e.g. Door No. 42, Floor 2, Spencer Plaza"
            value={value.line1 || ''}
            onChange={(e) => handleFieldChange('line1', e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        {/* Address Line 2 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground">Address Line 2</label>
            <span className="text-[10px] text-muted-foreground">Street Name, Road, Industrial Area</span>
          </div>
          <Input
            disabled={disabled}
            placeholder="e.g. 769 Anna Salai, Mount Road"
            value={value.line2 || ''}
            onChange={(e) => handleFieldChange('line2', e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        {/* Address Line 3 (Optional) */}
        {visibleLines >= 3 && (
          <div className="space-y-1 animate-in fade-in">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">Address Line 3</label>
              <button
                type="button"
                onClick={() => handleRemoveLine(3)}
                className="text-[11px] text-rose-500 hover:text-rose-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                title="Remove Address Line 3"
              >
                <Trash2 className="h-3 w-3" />
                <span>Remove</span>
              </button>
            </div>
            <Input
              disabled={disabled}
              placeholder="e.g. Near LIC Metro Station, Guindy Industrial Area"
              value={value.line3 || ''}
              onChange={(e) => handleFieldChange('line3', e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        )}

        {/* Address Line 4 (Optional) */}
        {visibleLines >= 4 && (
          <div className="space-y-1 animate-in fade-in">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">Address Line 4</label>
              <button
                type="button"
                onClick={() => handleRemoveLine(4)}
                className="text-[11px] text-rose-500 hover:text-rose-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                title="Remove Address Line 4"
              >
                <Trash2 className="h-3 w-3" />
                <span>Remove</span>
              </button>
            </div>
            <Input
              disabled={disabled}
              placeholder="e.g. Phase 2 Extension, Block C"
              value={value.line4 || ''}
              onChange={(e) => handleFieldChange('line4', e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        )}

        {/* Address Line 5 (Optional) */}
        {visibleLines >= 5 && (
          <div className="space-y-1 animate-in fade-in">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-foreground">Address Line 5</label>
              <button
                type="button"
                onClick={() => handleRemoveLine(5)}
                className="text-[11px] text-rose-500 hover:text-rose-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                title="Remove Address Line 5"
              >
                <Trash2 className="h-3 w-3" />
                <span>Remove</span>
              </button>
            </div>
            <Input
              disabled={disabled}
              placeholder="e.g. Landmark / Delivery Dispatch Bay 4"
              value={value.line5 || ''}
              onChange={(e) => handleFieldChange('line5', e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        )}

        {/* Add Address Line Button (up to 5 lines maximum) */}
        {visibleLines < 5 && (
          <div className="pt-0.5">
            <button
              type="button"
              onClick={handleAddLine}
              disabled={disabled}
              className="text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 font-semibold inline-flex items-center gap-1.5 py-1 px-2 rounded-md hover:bg-blue-50 dark:hover:bg-blue-950/40 border border-dashed border-blue-300 dark:border-blue-700 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Address Line {visibleLines + 1} (Up to 5)</span>
            </button>
          </div>
        )}
      </div>

      {/* Pincode, City, State Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 border-t border-slate-200/50 dark:border-border/50">
        {/* Pincode */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground">
              Pincode {required && <span className="text-rose-500">*</span>}
            </label>
            {isLookingUp && (
              <span className="text-[10px] text-blue-600 font-medium animate-pulse flex items-center gap-0.5">
                <Sparkles className="h-2.5 w-2.5" /> Finding...
              </span>
            )}
          </div>
          <Input
            required={required}
            disabled={disabled}
            placeholder="6-digit PIN (e.g. 600002)"
            value={value.pincode || ''}
            onChange={(e) => handlePincodeChange(e.target.value)}
            maxLength={6}
            className="h-9 text-xs font-mono"
          />
        </div>

        {/* City (Prepopulated from pincode, editable by user) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground">
              City {required && <span className="text-rose-500">*</span>}
            </label>
            <span className="text-[10px] text-muted-foreground">Editable</span>
          </div>
          <Input
            required={required}
            disabled={disabled}
            placeholder="e.g. Chennai, Madurai"
            value={value.city || ''}
            onChange={(e) => handleFieldChange('city', e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        {/* State (Prepopulated from pincode, editable by user) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-foreground">
              State {required && <span className="text-rose-500">*</span>}
            </label>
            <span className="text-[10px] text-muted-foreground">Editable</span>
          </div>
          <Input
            required={required}
            disabled={disabled}
            placeholder="e.g. Tamil Nadu, Karnataka"
            value={value.state || ''}
            onChange={(e) => handleFieldChange('state', e.target.value)}
            className="h-9 text-xs"
          />
        </div>
      </div>
    </div>
  );
};
