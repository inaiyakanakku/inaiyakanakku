import { describe, it, expect, vi } from 'vitest';
import { sanitizeErrorMessage, notifyError, notifySuccess } from '../src/lib/notify';
import { ErrorBoundary } from '../src/components/common/ErrorBoundary';

describe('Error Sanitization and Handling', () => {
  it('converts raw technical TypeError into customer-friendly message', () => {
    const raw = "TypeError: Cannot read properties of undefined (reading 'map')";
    const result = sanitizeErrorMessage(raw);
    expect(result.message).toBe('Sorry for the inconvenience!');
    expect(result.description).toContain('Please try again in a moment or refresh');
  });

  it('converts network / fetch errors into customer-friendly message', () => {
    const raw = 'TypeError: Failed to fetch';
    const result = sanitizeErrorMessage(raw);
    expect(result.message).toBe('Sorry for the inconvenience!');
    expect(result.description).toBeDefined();
  });

  it('converts database and SQL constraint errors into customer-friendly message', () => {
    const raw = 'error: duplicate key value violates unique constraint "users_email_key" in postgres pglite';
    const result = sanitizeErrorMessage(raw);
    expect(result.message).toBe('Sorry for the inconvenience!');
  });

  it('converts server 500 error strings into customer-friendly message', () => {
    const raw = 'Internal Server Error (500): Database connection dropped';
    const result = sanitizeErrorMessage(raw);
    expect(result.message).toBe('Sorry for the inconvenience!');
  });

  it('converts JSON parse syntax errors into customer-friendly message', () => {
    const raw = 'SyntaxError: Unexpected token < in JSON at position 0';
    const result = sanitizeErrorMessage(raw);
    expect(result.message).toBe('Sorry for the inconvenience!');
  });

  it('preserves clean user-friendly validation messages', () => {
    const userMessage = 'Customer legal name is required.';
    const result = sanitizeErrorMessage(userMessage);
    expect(result.message).toBe(userMessage);
  });

  it('handles empty or non-string inputs safely with friendly fallback', () => {
    // @ts-expect-error test invalid input
    const resultEmpty = sanitizeErrorMessage(null);
    expect(resultEmpty.message).toBe('Sorry for the inconvenience!');
  });

  it('dispatches billing:notify with sanitized error payload', () => {
    let capturedEvent: any = null;
    const fakeWindow = {
      dispatchEvent: (event: any) => {
        capturedEvent = event;
        return true;
      },
    };

    const originalWindow = (global as any).window;
    const originalCustomEvent = (global as any).CustomEvent;

    (global as any).window = fakeWindow;
    (global as any).CustomEvent = class CustomEvent {
      type: string;
      detail: any;
      constructor(type: string, opts?: any) {
        this.type = type;
        this.detail = opts?.detail;
      }
    };

    try {
      notifyError('TypeError: Cannot read property of null');
      expect(capturedEvent).not.toBeNull();
      expect(capturedEvent.type).toBe('billing:notify');
      expect(capturedEvent.detail.type).toBe('error');
      expect(capturedEvent.detail.message).toBe('Sorry for the inconvenience!');
      expect(capturedEvent.detail.description).toContain('Please try again in a moment');
    } finally {
      (global as any).window = originalWindow;
      (global as any).CustomEvent = originalCustomEvent;
    }
  });
});

describe('ErrorBoundary Component', () => {
  it('exports ErrorBoundary class component', () => {
    expect(ErrorBoundary).toBeDefined();
    expect(typeof ErrorBoundary).toBe('function');
  });

  it('computes correct derived state from caught error', () => {
    const mockError = new Error('Test crash in component');
    const state = ErrorBoundary.getDerivedStateFromError(mockError);
    expect(state.hasError).toBe(true);
    expect(state.error).toBe(mockError);
  });
});
