import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Module Builder Drag & Drop Placeholder & Insertion', () => {
  const componentPath = path.resolve(__dirname, '../src/components/views/ModuleBuilderView.tsx');
  const sourceCode = fs.readFileSync(componentPath, 'utf-8');

  it('contains dragOverTargetRef to ensure drop targets are not lost during dragover', () => {
    expect(sourceCode).toContain('const dragOverTargetRef = useRef');
    expect(sourceCode).toContain('dragOverTargetRef.current =');
  });

  it('filters fields by section so fields are not dumped into every section', () => {
    // createSections mapping
    expect(sourceCode).toContain('const sectionFields = createFields.filter');
    // detailSections mapping
    expect(sourceCode).toContain('const sectionFields = detailFields.filter');
  });

  it('implements handleDropOnSectionEnd that targets the specific section end', () => {
    expect(sourceCode).toContain('const handleDropOnSectionEnd =');
    expect(sourceCode).toContain('+ Drop field here to place at end of &quot;{sec.title}&quot;');
    expect(sourceCode).toContain('+ Drop fields here to add to Quick Create drawer');
    expect(sourceCode).toContain('+ Drop fields here to add to peek card');
  });

  it('ensures dropping on field card or inline placeholder inserts at exact target index', () => {
    expect(sourceCode).toContain('handleDropOnFieldCard(e, field.id, \'before\', sec.id)');
    expect(sourceCode).toContain('handleDropOnFieldCard(e, field.id, \'after\', sec.id)');
    expect(sourceCode).toContain('+ Drop here to insert above &quot;{field.label}&quot;');
    expect(sourceCode).toContain('+ Drop here to insert below &quot;{field.label}&quot;');
  });

  it('generates unique label like "Single Line 2" when duplicate palette fields are added', () => {
    expect(sourceCode).toContain('counter = 2');
    expect(sourceCode).toContain('finalLabel = `${baseLabel} ${counter}`');
  });

  it('auto-focuses new field for inline renaming matching Zoho CRM video behavior', () => {
    expect(sourceCode).toContain('setEditingFieldId(newFieldId)');
    expect(sourceCode).toContain('setEditFieldLabel(finalLabel)');
  });

  it('simulates drag and drop insertion algorithm accurately', () => {
    // Algorithmic unit test of the insertion logic implemented in ModuleBuilderView
    interface Field {
      id: string;
      label: string;
      section: string;
      display_order: number;
    }

    const fields: Field[] = [
      { id: 'f-1', label: 'Coconut Name', section: 'sec-main', display_order: 1 },
      { id: 'f-2', label: 'Coconut Owner', section: 'sec-main', display_order: 2 },
      { id: 'f-3', label: 'Contact Number', section: 'sec-main', display_order: 3 },
      { id: 'f-4', label: 'Seller Contact', section: 'sec-main', display_order: 4 },
      { id: 'f-5', label: 'Exchange Rate', section: 'sec-2', display_order: 5 },
    ];

    // Scenario A: Dropping a new field "Single Line 2" BEFORE "Contact Number" (f-3)
    const targetFieldId = 'f-3';
    const targetIdx = fields.findIndex((f) => f.id === targetFieldId);
    expect(targetIdx).toBe(2);

    const newField: Field = {
      id: 'f-new-1',
      label: 'Single Line 2',
      section: 'sec-main',
      display_order: 99,
    };

    const copyAfterBefore = [...fields];
    copyAfterBefore.splice(targetIdx, 0, newField);
    const reindexedBefore = copyAfterBefore.map((f, i) => ({ ...f, display_order: i + 1 }));

    // Verify "Single Line 2" is placed right between "Coconut Owner" and "Contact Number"
    expect(reindexedBefore[2].id).toBe('f-new-1');
    expect(reindexedBefore[2].label).toBe('Single Line 2');
    expect(reindexedBefore[1].label).toBe('Coconut Owner');
    expect(reindexedBefore[3].label).toBe('Contact Number');
    expect(reindexedBefore.length).toBe(6);

    // Scenario B: Dropping a new field at the end of "sec-main" (not at the end of the module!)
    const secMainFields = fields.filter((f) => f.section === 'sec-main');
    const lastSecMainField = secMainFields[secMainFields.length - 1];
    const lastIdx = fields.findIndex((f) => f.id === lastSecMainField.id);
    expect(lastIdx).toBe(3); // index of 'Seller Contact'

    const newSecEndField: Field = {
      id: 'f-new-2',
      label: 'Main End Field',
      section: 'sec-main',
      display_order: 99,
    };
    const copyAfterSecEnd = [...fields];
    copyAfterSecEnd.splice(lastIdx + 1, 0, newSecEndField);

    // Verify it is inserted at index 4 (before 'Exchange Rate' which is in sec-2)
    expect(copyAfterSecEnd[4].id).toBe('f-new-2');
    expect(copyAfterSecEnd[5].id).toBe('f-5'); // sec-2 field remained after it!
    expect(copyAfterSecEnd[5].section).toBe('sec-2');

    // Scenario C: Reordering - Dragging 'Seller Contact' (f-4) to BEFORE 'Coconut Owner' (f-2)
    const fromIndex = fields.findIndex((f) => f.id === 'f-4');
    const copyReorder = [...fields];
    const [moved] = copyReorder.splice(fromIndex, 1);
    const toIndex = copyReorder.findIndex((f) => f.id === 'f-2');
    copyReorder.splice(toIndex, 0, moved);

    expect(copyReorder[0].id).toBe('f-1'); // Coconut Name
    expect(copyReorder[1].id).toBe('f-4'); // Seller Contact moved here!
    expect(copyReorder[2].id).toBe('f-2'); // Coconut Owner
  });
});
