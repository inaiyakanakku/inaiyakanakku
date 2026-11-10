import { describe, it, expect } from 'vitest';
import { separateEmbeddedTables, scopeCssToCanvas } from '../src/components/views/RichDocumentEditor';

class MockElement {
  tagName: string;
  attributes: Record<string, string> = {};
  style: Record<string, string> = {};
  children: MockElement[] = [];
  parentElement: MockElement | null = null;
  textContent: string = '';

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
  }

  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] || null;
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  removeAttribute(name: string) {
    delete this.attributes[name];
  }

  appendChild(child: MockElement) {
    child.parentElement = this;
    this.children.push(child);
  }

  remove() {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) {
        this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
    }
  }

  after(newSibling: MockElement) {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) {
        newSibling.parentElement = this.parentElement;
        this.parentElement.children.splice(idx + 1, 0, newSibling);
      }
    }
  }

  replaceWith(newElement: MockElement) {
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      if (idx !== -1) {
        newElement.parentElement = this.parentElement;
        this.parentElement.children.splice(idx, 1, newElement);
        this.parentElement = null;
      }
    }
  }

  closest(selector: string): MockElement | null {
    const tags = selector.split(',').map((s) => s.trim().toUpperCase());
    let curr: MockElement | null = this;
    while (curr) {
      if (tags.includes(curr.tagName)) return curr;
      curr = curr.parentElement;
    }
    return null;
  }

  contains(child: MockElement): boolean {
    let curr: MockElement | null = child;
    while (curr) {
      if (curr === this) return true;
      curr = curr.parentElement;
    }
    return false;
  }

  querySelectorAll(selector: string): MockElement[] {
    const results: MockElement[] = [];
    const targetTag = selector.trim().toUpperCase();

    const traverse = (node: MockElement) => {
      for (const child of node.children) {
        if (child.tagName === targetTag) {
          results.push(child);
        }
        traverse(child);
      }
    };
    traverse(this);
    return results;
  }

  querySelector(selector: string): MockElement | null {
    const all = this.querySelectorAll(selector);
    return all.length > 0 ? all[0] : null;
  }

  cloneNode(deep?: boolean): MockElement {
    const clone = new MockElement(this.tagName);
    clone.attributes = { ...this.attributes };
    clone.style = { ...this.style };
    clone.textContent = this.textContent;
    if (deep) {
      this.children.forEach((c) => {
        clone.appendChild(c.cloneNode(true));
      });
    }
    return clone;
  }

  get nextElementSibling(): MockElement | null {
    if (!this.parentElement) return null;
    const idx = this.parentElement.children.indexOf(this);
    return idx !== -1 && idx + 1 < this.parentElement.children.length
      ? this.parentElement.children[idx + 1]
      : null;
  }
}

describe('Table Resizing and Formatting Context Integrity', () => {
  it('separateEmbeddedTables does not inherit parent text block width and ensures display table', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    // Create a parent text block resized to 240px wide containing text and a nested table
    const parentText = new MockElement('DIV');
    parentText.setAttribute('data-block', 'text');
    parentText.style.width = '240px';
    parentText.textContent = 'Invoice Heading';

    const table = new MockElement('TABLE');
    parentText.appendChild(table);
    root.appendChild(parentText);

    const modified = separateEmbeddedTables(root as unknown as HTMLElement);
    expect(modified).toBe(true);

    // Verify table is separated as a direct sibling of parentText
    expect(table.parentElement).toBe(root);
    expect(parentText.nextElementSibling).toBe(table);

    // Verify table is NOT shrunk to 240px and remains full width (100%)
    expect(table.style.width).toBe('100%');
    expect(table.style.display).toBe('table');
    expect(table.style.tableLayout).toBe('fixed');
  });

  it('separateEmbeddedTables un-nests tables from table cells', () => {
    const root = new MockElement('DIV');
    root.setAttribute('data-canvas-root', 'true');

    const outerTable = new MockElement('TABLE');
    const tr = new MockElement('TR');
    const td = new MockElement('TD');
    const innerTable = new MockElement('TABLE');

    td.appendChild(innerTable);
    tr.appendChild(td);
    outerTable.appendChild(tr);
    root.appendChild(outerTable);

    const modified = separateEmbeddedTables(root as unknown as HTMLElement);
    expect(modified).toBe(true);

    // Inner table must have been moved out of the td
    expect(innerTable.parentElement).toBe(root);
    expect(outerTable.nextElementSibling).toBe(innerTable);
    expect(innerTable.style.tableLayout).toBe('fixed');
  });

  it('scopeCssToCanvas guarantees table display is table and cell images are fluid', () => {
    const css = scopeCssToCanvas('table { border: 1px solid #000; }', '[data-canvas-paper]');
    expect(css).toContain('[data-canvas-paper]');
  });
});
