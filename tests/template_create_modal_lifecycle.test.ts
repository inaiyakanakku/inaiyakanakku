import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Template Creation Modal Lifecycle and URL Synchronization', () => {
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const templateBuilderSrc = fs.readFileSync(path.resolve('src/components/views/TemplateBuilderView.tsx'), 'utf8');
  const settingsViewSrc = fs.readFileSync(path.resolve('src/components/views/SettingsView.tsx'), 'utf8');

  it('verifies App.tsx route parsing excludes gallery and designer from being treated as template IDs', () => {
    // Check route parsing in template routes
    expect(appSrc).toContain("parts.length === 1 || parts[1] === 'gallery' || parts[1] === 'designer'");
    // Check route parsing in settings/templates routes
    expect(appSrc).toContain("if (parts[2] === 'gallery' || parts[2] === 'designer')");
  });

  it('verifies SettingsView correctly classifies template studio modes from URL hash', () => {
    // Initializer in SettingsView must treat /create and /new as manager, not designer
    expect(settingsViewSrc).toContain("if (id === 'gallery') return 'gallery';");
    expect(settingsViewSrc).toContain("if (id === 'create' || id === 'new') return 'manager';");

    // syncFromLocation in SettingsView must handle gallery and create routes cleanly
    expect(settingsViewSrc).toContain("if (id === 'gallery') {\n          setCurrentSection('templates');\n          setTemplateStudioMode('gallery');");
    expect(settingsViewSrc).toContain("else if (id === 'create' || id === 'new') {\n          setCurrentSection('templates');\n          setTemplateStudioMode('manager');");
  });

  it('verifies TemplateBuilderView has guarded create modal lifecycle refs and methods', () => {
    // Guard ref against repeated create modal popups
    expect(templateBuilderSrc).toContain('const hasHandledCreateModalRef = useRef(false);');

    // openCreateModal marks ref true
    expect(templateBuilderSrc).toContain('hasHandledCreateModalRef.current = true;');

    // handleCloseCreateModal resets ref to false and replaces URL if on /create or /new
    expect(templateBuilderSrc).toContain('const handleCloseCreateModal = () => {');
    expect(templateBuilderSrc).toContain('setIsCreateModalOpen(false);');
    expect(templateBuilderSrc).toContain('hasHandledCreateModalRef.current = false;');
    expect(templateBuilderSrc).toContain("window.history.replaceState({ tab: 'templates' }, '', baseHash);");
  });

  it('verifies advancing to gallery and designer replaces URL and prevents modal re-firing', () => {
    // In handleContinueToGallery:
    expect(templateBuilderSrc).toContain('setGalleryModule(createModalModule);');
    expect(templateBuilderSrc).toContain('setTemplateViewMode(\'gallery\');');
    expect(templateBuilderSrc).toContain("const galleryHash = isSettings ? '#/settings/templates/gallery' : '#/templates/gallery';");
    expect(templateBuilderSrc).toContain("window.history.replaceState({ tab: 'templates', mode: 'gallery' }, '', galleryHash);");

    // In handleSelectGalleryPreset:
    expect(templateBuilderSrc).toContain('setTemplateViewMode(\'designer\');');
    expect(templateBuilderSrc).toContain("const designerHash = isSettings ? '#/settings/templates/designer' : '#/templates/designer';");
    expect(templateBuilderSrc).toContain("window.history.replaceState({ tab: 'templates', mode: 'designer' }, '', designerHash);");
  });

  it('verifies syncTemplateFromUrl does not have circular mode dependency loop and respects handled modal guard', () => {
    // syncTemplateFromUrl effect dependency array must NOT include mode
    // It should be [token, initialTemplateId, initialCreate, initialEdit]
    const syncEffectIdx = templateBuilderSrc.indexOf('// Sync template from URL hash upon reload or history navigation');
    expect(syncEffectIdx).toBeGreaterThan(-1);
    const syncEffectCode = templateBuilderSrc.slice(syncEffectIdx, syncEffectIdx + 3500);

    expect(syncEffectCode).toContain('}, [token, initialTemplateId, initialCreate, initialEdit]);');
    expect(syncEffectCode).not.toContain(', initialEdit, mode]);');

    // Only open create modal if not already handled
    expect(syncEffectCode).toContain('else if (isCreate && !hasHandledCreateModalRef.current) {');
    expect(syncEffectCode).toContain('openCreateModal();');
  });

  it('verifies Create Modal JSX wires up handleCloseCreateModal on Cancel, X, and backdrop click', () => {
    expect(templateBuilderSrc).toContain('onClick={handleCloseCreateModal}');
    expect(templateBuilderSrc).toContain('if (e.target === e.currentTarget) handleCloseCreateModal();');
  });

  it('verifies "Set a Table" popup has clean Rows & Columns labels without broken inline row/col buttons', () => {
    const editorSrc = fs.readFileSync(path.resolve('src/components/views/RichDocumentEditor.tsx'), 'utf8');
    const tableModalIdx = editorSrc.indexOf('MODAL 1: "Set a Table" Modal');
    expect(tableModalIdx).toBeGreaterThan(-1);

    const tableModalSlice = editorSrc.slice(tableModalIdx, tableModalIdx + 3500);

    // Modal must contain clean labels
    expect(tableModalSlice).toContain('<label className="text-xs font-semibold text-muted-foreground">Rows</label>');
    expect(tableModalSlice).toContain('<label className="text-xs font-semibold text-muted-foreground">Columns</label>');

    // Modal must NOT contain inline "+ Row", "- Row", "+ Col", "- Col" buttons that break UI
    expect(tableModalSlice).not.toContain('+ Row');
    expect(tableModalSlice).not.toContain('- Row');
    expect(tableModalSlice).not.toContain('+ Col');
    expect(tableModalSlice).not.toContain('- Col');

    // Sidebar table management section still preserves row/column management buttons
    expect(editorSrc).toContain('+ Add Row');
    expect(editorSrc).toContain('- Delete Row');
    expect(editorSrc).toContain('+ Add Column');
    expect(editorSrc).toContain('- Delete Column');
  });
});
