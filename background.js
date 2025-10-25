// YouTube Auto Reply Background Service Worker
console.log('YouTube Auto Reply Background Script loaded');

// Install event
chrome.runtime.onInstalled.addListener((details) => {
    console.log('Extension installed/updated:', details);
    
    // Set default settings
    chrome.storage.local.set({
        isEnabled: false,
        apiKey: '',
        defaultMessage: 'Cảm ơn bạn đã xem video! 😊',
        replyDelay: 2,
        maxReplies: 50,
        ignoreKeywords: 'spam, bot, fake'
    });
});

// Listen for messages from popup or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Background received message:', request);
    
    if (request.action === 'getSettings') {
        chrome.storage.local.get([
            'isEnabled', 'apiKey', 'defaultMessage', 'replyDelay', 'maxReplies', 'ignoreKeywords'
        ]).then(result => {
            sendResponse(result);
        }).catch(error => {
            console.error('Error getting settings:', error);
            sendResponse({ error: error.message });
        });
        return true; // Keep message channel open
    }
    
    if (request.action === 'saveSettings') {
        chrome.storage.local.set(request.settings).then(() => {
            sendResponse({ success: true });
        }).catch(error => {
            console.error('Error saving settings:', error);
            sendResponse({ error: error.message });
        });
        return true; // Keep message channel open
    }
    
    return false;
});

// Handle extension icon click
chrome.action.onClicked.addListener((tab) => {
    console.log('Extension icon clicked on tab:', tab.url);
});

// Monitor tab updates to inject content script if needed
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab.url && tab.url.includes('youtube.com')) {
        console.log('YouTube page loaded:', tab.url);
    }
});

// Handle storage changes
chrome.storage.onChanged.addListener((changes, namespace) => {
    console.log('Storage changed:', changes, 'in namespace:', namespace);
    
    // Update badge text based on enabled state
    if (changes.isEnabled) {
        const isEnabled = changes.isEnabled.newValue;
        chrome.action.setBadgeText({
            text: isEnabled ? 'ON' : ''
        });
        chrome.action.setBadgeBackgroundColor({
            color: isEnabled ? '#4CAF50' : '#FF5722'
        });
    }
});

// Initialize badge on startup
chrome.storage.local.get(['isEnabled']).then(result => {
    const isEnabled = result.isEnabled || false;
    chrome.action.setBadgeText({
        text: isEnabled ? 'ON' : ''
    });
    chrome.action.setBadgeBackgroundColor({
        color: isEnabled ? '#4CAF50' : '#FF5722'
    });
});

// Alarm handler for scheduled tasks (if needed)
chrome.alarms.onAlarm.addListener((alarm) => {
    console.log('Alarm triggered:', alarm.name);
    
    if (alarm.name === 'autoReplyCheck') {
        // Check if auto reply should be running
        // Implementation depends on your specific needs
    }
});

// Context menu setup (optional)
chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: 'autoReply',
        title: 'Auto Reply YouTube Comments',
        contexts: ['page'],
        documentUrlPatterns: ['*://www.youtube.com/*', '*://youtube.com/*']
    });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'autoReply') {
        // Send message to content script to start auto reply
        chrome.tabs.sendMessage(tab.id, { action: 'openSettings' });
    }
});

// Keep service worker alive
const keepAlive = () => setInterval(chrome.runtime.getPlatformInfo, 20000);
chrome.runtime.onStartup.addListener(keepAlive);
keepAlive();