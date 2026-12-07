const MENU_QUICK_BILL = 'inaiya-quick-bill';
const MENU_LOOKUP = 'inaiya-lookup';
const ALARM_SYNC_BADGE = 'inaiya-sync-badge';

const PROD_API_BASE = 'https://www.inaiyakanakku.com/api/v1';
const DEV_API_BASE = 'http://localhost:3000/api/v1';

interface StoredSessionState {
  inaiya_token?: string;
  inaiya_company_id?: string;
  inaiya_api_env?: 'production' | 'localhost';
}

async function setupExtensionDefaults(): Promise<void> {
  if (chrome.sidePanel?.setPanelBehavior) {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }

  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: MENU_QUICK_BILL,
      title: 'Inaiya Kanakku: Create Quick Invoice with selection',
      contexts: ['selection'],
    });
    chrome.contextMenus.create({
      id: MENU_LOOKUP,
      title: 'Inaiya Kanakku: Look up customer or product',
      contexts: ['selection'],
    });
  } catch (err) {
    console.warn('[ServiceWorker] Context menu registration skipped:', err);
  }

  const existingAlarm = await chrome.alarms.get(ALARM_SYNC_BADGE);
  if (!existingAlarm) {
    chrome.alarms.create(ALARM_SYNC_BADGE, { periodInMinutes: 15 });
  }
}

async function refreshOverdueBadge(): Promise<void> {
  const stored = (await chrome.storage.local.get([
    'inaiya_token',
    'inaiya_company_id',
    'inaiya_api_env',
  ])) as StoredSessionState;

  if (!stored.inaiya_token) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }

  const baseUrl = stored.inaiya_api_env === 'localhost' ? DEV_API_BASE : PROD_API_BASE;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${stored.inaiya_token}`,
  };
  if (stored.inaiya_company_id) {
    headers['X-Company-Id'] = stored.inaiya_company_id;
  }

  try {
    const res = await fetch(`${baseUrl}/dashboard/metrics`, { headers });
    if (res.status === 401 || res.status === 403) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }
    if (!res.ok) return;

    const json = await res.json();
    const metrics = json?.data ?? json;
    const overdueCount = Number(
      metrics?.invoicesSummary?.overdueCount ??
        metrics?.invoicesSummary?.overdue_count ??
        0
    );

    if (overdueCount > 0) {
      await chrome.action.setBadgeText({ text: overdueCount > 99 ? '99+' : String(overdueCount) });
      await chrome.action.setBadgeBackgroundColor({ color: '#DC2626' });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Offline or server unreachable — keep silent cleanly
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  await setupExtensionDefaults();
  await refreshOverdueBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await setupExtensionDefaults();
  await refreshOverdueBadge();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const selectionText = String(info.selectionText || '').trim();
  if (!selectionText) return;

  const targetAction = info.menuItemId === MENU_LOOKUP ? 'lookup' : 'quick-bill';

  // Open side panel synchronously within user gesture before awaiting async storage writes
  if (tab?.id && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
  } else if (tab?.windowId && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }

  void (async () => {
    await chrome.storage.local.set({
      inaiya_pending_context: {
        action: targetAction,
        text: selectionText,
        createdAt: Date.now(),
      },
    });
    chrome.runtime.sendMessage({
      type: 'CONTEXT_SELECTION',
      action: targetAction,
      text: selectionText,
    }).catch(() => {});
  })();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_SYNC_BADGE) {
    await refreshOverdueBadge();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'REFRESH_BADGE') {
    (async () => {
      await refreshOverdueBadge();
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (message?.type === 'NOTIFY') {
    (async () => {
      try {
        await chrome.notifications.create({
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
          title: String(message.title || 'Inaiya Kanakku'),
          message: String(message.message || ''),
        });
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : 'Notification failed' });
      }
    })();
    return true;
  }

  return false;
});
