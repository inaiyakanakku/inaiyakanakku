export type PublicLegalPage = 'privacy' | 'terms' | 'delete-account' | 'contact';

export function getPublicLegalPageFromLocation(): PublicLegalPage | null {
  if (typeof window === 'undefined') return null;
  const path = (window.location.pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  const hash = (window.location.hash || '').replace(/^[#/!]+|\/+$/g, '').toLowerCase();
  const target = path || hash;

  if (target === 'privacy' || target === 'privacy-policy') return 'privacy';
  if (target === 'terms' || target === 'terms-of-service') return 'terms';
  if (target === 'delete-account' || target === 'account-deletion') return 'delete-account';
  if (target === 'contact' || target === 'contact-us') return 'contact';
  return null;
}

export function getPortalInvoiceTokenFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const pathname = window.location.pathname || '';
  const pathMatch = pathname.match(/^\/portal\/invoice\/([^/?#]+)\/?$/i);
  if (pathMatch?.[1]) {
    return decodeURIComponent(pathMatch[1]);
  }
  const hash = (window.location.hash || '').replace(/^#\/?/, '');
  const hashMatch = hash.match(/^portal\/invoice\/([^/?#]+)/i);
  if (hashMatch?.[1]) {
    return decodeURIComponent(hashMatch[1]);
  }
  return null;
}
