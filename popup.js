document.addEventListener('DOMContentLoaded', function() {
    loadSettings();
    initEventListeners();
});

function loadSettings() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.sync.get(['autoReplyEnabled'], function(result) {
            const isEnabled = result.autoReplyEnabled || false;
            updateUI(isEnabled);
        });
    } else {
        const isEnabled = false;
        updateUI(isEnabled);
    }
}

function initEventListeners() {
    document.getElementById('toggle-switch').addEventListener('change', function() {
        const isEnabled = this.checked;
        saveSettings(isEnabled);
        updateUI(isEnabled);
        sendMessageToContentScript('toggleAutoReply', { enabled: isEnabled });
    });
}

function saveSettings(isEnabled) {
    if (typeof chrome !== 'undefined' && chrome.storage) {
        chrome.storage.sync.set({
            autoReplyEnabled: isEnabled
        });
    }
}

function updateUI(isEnabled) {
    const toggleSwitch = document.getElementById('toggle-switch');
    const toggleLabel = document.getElementById('toggle-label');
    const statusText = document.getElementById('status-text');

    toggleSwitch.checked = isEnabled;

    if (isEnabled) {
        toggleLabel.classList.add('active');
        statusText.textContent = 'Đang BẬT';
        statusText.classList.remove('inactive');
        statusText.classList.add('active');
    } else {
        toggleLabel.classList.remove('active');
        statusText.textContent = 'Đang TẮT';
        statusText.classList.remove('active');
        statusText.classList.add('inactive');
    }
}

function sendMessageToContentScript(action, data = {}) {
    if (typeof chrome !== 'undefined' && chrome.tabs) {
        chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
            if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                    action: action,
                    data: data
                }, function(response) {
                    if (chrome.runtime.lastError) {
                        console.log('Content script chưa được inject:', chrome.runtime.lastError.message);
                    } else {
                        console.log('Message sent:', action, response);
                    }
                });
            }
        });
    } else {
        console.log('Chrome extension context not available');
    }
}
// Tab switching functionality
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

tabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const tabName = tab.getAttribute('data-tab');
        
        // Remove active class from all tabs and contents
        tabs.forEach(t => t.classList.remove('active'));
        tabContents.forEach(content => content.classList.remove('active'));
        
        // Add active class to clicked tab and corresponding content
        tab.classList.add('active');
        document.getElementById(`${tabName}-tab`).classList.add('active');
    });
});

// Main tab functionality
const toggleSwitch = document.getElementById('toggle-switch');
const toggleLabel = document.getElementById('toggle-label');
const statusText = document.getElementById('status-text');

toggleSwitch.addEventListener('change', function() {
    if (this.checked) {
        toggleLabel.classList.add('active');
        statusText.textContent = 'Đang BẬT';
        statusText.className = 'status-text active';
        
        // Save toggle state
        chrome.storage.local.set({ isEnabled: true });
    } else {
        toggleLabel.classList.remove('active');
        statusText.textContent = 'Đang TẮT';
        statusText.className = 'status-text inactive';
        
        // Save toggle state
        chrome.storage.local.set({ isEnabled: false });
    }
});

// Settings functionality
const settingsForm = {
    apiKey: document.getElementById('api-key'),
    defaultPrompt: document.getElementById('default-prompt'),
    replyDelay: document.getElementById('reply-delay'),
    maxReplies: document.getElementById('max-replies'),
    ignoreKeywords: document.getElementById('ignore-keywords'),
    saveButton: document.getElementById('save-settings'),
    saveStatus: document.getElementById('save-status'),
    apiStatus: document.getElementById('api-status')
};

// Load saved settings using Chrome Storage API
async function loadSettings() {
    try {
        const result = await chrome.storage.local.get([
            'apiKey',
            'defaultPrompt', 
            'replyDelay',
            'maxReplies',
            'ignoreKeywords',
            'isEnabled'
        ]);
        
        // Load form values
        settingsForm.apiKey.value = result.apiKey || '';
        settingsForm.defaultPrompt.value = result.defaultPrompt || `Detect the language of the viewer comment and reply thoughtfully in the same language.Respond naturally and warmly, avoiding overwhelming or too many questions.You can include a friendly comment or one gentle follow-up question to engage the viewer. Be neutral and avoid offense.`;
        settingsForm.replyDelay.value = result.replyDelay || '2';
        settingsForm.maxReplies.value = result.maxReplies || '50';
        settingsForm.ignoreKeywords.value = result.ignoreKeywords || 'spam, bot, fake';
        
        // Load toggle state
        const isEnabled = result.isEnabled || false;
        toggleSwitch.checked = isEnabled;
        if (isEnabled) {
            toggleLabel.classList.add('active');
            statusText.textContent = 'Đang BẬT';
            statusText.className = 'status-text active';
        }
        
        updateApiStatus();
    } catch (error) {
        console.error('Error loading settings:', error);
        showSaveStatus('Lỗi khi tải cài đặt!', 'error');
    }
}

// Save settings using Chrome Storage API
async function saveSettings() {
    const settings = {
        apiKey: settingsForm.apiKey.value.trim(),
        defaultPrompt: settingsForm.defaultPrompt.value.trim(),
        replyDelay: parseInt(settingsForm.replyDelay.value) || 2,
        maxReplies: parseInt(settingsForm.maxReplies.value) || 50,
        ignoreKeywords: settingsForm.ignoreKeywords.value.trim(),
    };
    
    try {
        await chrome.storage.local.set(settings);
        showSaveStatus('Đã lưu thành công!', 'success');
        updateApiStatus();
    } catch (error) {
        console.error('Error saving settings:', error);
        showSaveStatus('Lỗi khi lưu cài đặt!', 'error');
    }
}

// Show save status message
function showSaveStatus(message, type) {
    settingsForm.saveStatus.textContent = message;
    settingsForm.saveStatus.className = `save-status show ${type}`;
    settingsForm.saveStatus.style.background = 'yellow';
    settingsForm.saveStatus.style.padding = '5px 10px';
    settingsForm.saveStatus.style.borderRadius = '5px';
    
    setTimeout(() => {
        settingsForm.saveStatus.classList.remove('show');
    }, 3000);
}

// Update API status
function updateApiStatus() {
    const apiKey = settingsForm.apiKey.value.trim();
    if (apiKey) {
        settingsForm.apiStatus.textContent = 'Đã kết nối';
        settingsForm.apiStatus.className = 'api-status connected';
    } else {
        settingsForm.apiStatus.textContent = 'Chưa kết nối';
        settingsForm.apiStatus.className = 'api-status disconnected';
    }
}

// Validate settings
function validateSettings() {
    const apiKey = settingsForm.apiKey.value.trim();
    const defaultPrompt = settingsForm.defaultPrompt.value.trim();
    const replyDelay = parseInt(settingsForm.replyDelay.value);
    const maxReplies = parseInt(settingsForm.maxReplies.value);
    const ignoreKeywords = settingsForm.ignoreKeywords.value.trim();
    
    if (!apiKey) {
        showSaveStatus('Vui lòng nhập API Key!', 'error');
        return false;
    }
    
    if (!defaultPrompt) {
        showSaveStatus('Vui lòng nhập tin nhắn mặc định!', 'error');
        return false;
    }
    
    if (isNaN(replyDelay) || replyDelay < 1 || replyDelay > 60) {
        showSaveStatus('Độ trễ phải từ 1-60 giây!', 'error');
        return false;
    }
    
    if (isNaN(maxReplies) || maxReplies < 1) {
        showSaveStatus('Số lượng tối đa phải lớn hơn 0!', 'error');
        return false;
    }
    if (!ignoreKeywords) {
        showSaveStatus('Vui lòng nhập từ khóa bỏ qua!', 'error');
        return false;
    }
    
    return true;
}

// Event listeners
settingsForm.saveButton.addEventListener('click', () => {
    if (validateSettings()) {
        saveSettings();
    }
});

settingsForm.apiKey.addEventListener('input', updateApiStatus);


// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
});

// Load settings on page load
loadSettings();