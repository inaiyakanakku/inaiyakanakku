import React, { useState, useRef } from 'react';
import { Upload, X, Image as ImageIcon, Link as LinkIcon, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { notifyError, notifySuccess } from '@/lib/notify';

interface ProductImageUploadProps {
  value?: string;
  onChange: (imageUrl: string) => void;
  className?: string;
  title?: string;
  subtitle?: string;
  entityName?: string;
}

export function ProductImageUpload({
  value,
  onChange,
  className = '',
  title,
  subtitle,
  entityName = 'Photo',
}: ProductImageUploadProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const displayTitle = title || `Click to upload ${entityName.toLowerCase()}`;
  const displaySubtitle = subtitle || 'Drag & drop PNG, JPG, or WEBP (up to 5MB)';

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      notifyError('Please upload an image file (PNG, JPG, WEBP, or SVG).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      notifyError('Image size exceeds 5MB. Please upload a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      onChange(dataUrl);
      notifySuccess(`${entityName} photo added: ${file.name}`);
    };
    reader.onerror = () => {
      notifyError('Failed to read image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleApplyUrl = () => {
    if (!urlInput.trim()) return;
    onChange(urlInput.trim());
    setUrlInput('');
    setShowUrlInput(false);
    notifySuccess(`${entityName} photo URL applied`);
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          if (fileInputRef.current) fileInputRef.current.value = '';
        }}
      />

      {value ? (
        <div className="relative group w-full h-44 rounded-xl border border-border overflow-hidden bg-muted/20 flex items-center justify-center">
          <img
            src={value}
            alt={`${entityName} Preview`}
            className="w-full h-full object-contain p-2"
          />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 bg-card text-foreground text-xs"
            >
              <Upload className="h-3.5 w-3.5 mr-1" />
              Change
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleRemove}
              className="h-8 text-xs"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full h-36 border-2 border-dashed rounded-xl flex flex-col items-center justify-center p-4 text-center cursor-pointer transition-colors ${
            isDragOver
              ? 'border-primary bg-primary/5'
              : 'border-border/80 hover:border-primary/50 hover:bg-muted/30 bg-muted/10'
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-2">
            <ImageIcon className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold text-foreground">{displayTitle}</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">{displaySubtitle}</p>
        </div>
      )}

      {/* URL Input Switcher */}
      <div className="flex items-center justify-between text-[11px] text-muted-foreground px-1">
        <span>Supported: JPEG, PNG, WEBP, SVG</span>
        {!showUrlInput ? (
          <button
            type="button"
            onClick={() => setShowUrlInput(true)}
            className="text-primary hover:underline flex items-center gap-1 cursor-pointer"
          >
            <LinkIcon className="h-3 w-3" />
            Or enter image URL
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowUrlInput(false)}
            className="hover:underline cursor-pointer"
          >
            Cancel URL
          </button>
        )}
      </div>

      {showUrlInput && (
        <div className="flex items-center gap-1.5 pt-1">
          <Input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder={`https://example.com/${entityName.toLowerCase()}.jpg`}
            className="text-xs h-8"
          />
          <Button
            type="button"
            size="sm"
            onClick={handleApplyUrl}
            className="h-8 text-xs px-2.5"
          >
            <Check className="h-3.5 w-3.5 mr-1" />
            Apply
          </Button>
        </div>
      )}
    </div>
  );
}

export const PhotoUpload = ProductImageUpload;
export const PhotoUploadField = ProductImageUpload;
