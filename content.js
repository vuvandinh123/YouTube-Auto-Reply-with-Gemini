// YouTube Auto Reply Content Script với AI
console.log('YouTube Auto Reply Content Script loaded');

// Biến global
let isAutoReplyEnabled = false;
let isAutoReplyRunning = false;
let settings = {
  apiKey: '',
  defaultPrompt: `Detect the language of the viewer comment and reply thoughtfully in the same language.  
Respond naturally and warmly, avoiding overwhelming or too many questions.  
You can include a friendly comment or one gentle follow-up question to engage the viewer.  
Be neutral and avoid offense.`,
  replyDelay: 2,
  maxReplies: 50,
  ignoreKeywords: 'spam, bot, fake',
};

// Load settings từ chrome storage
async function loadSettings() {
  try {
    const result = await chrome.storage.local.get([
      'apiKey', 'defaultPrompt', 'replyDelay', 'maxReplies', 'ignoreKeywords', 'isEnabled','ignoreKeywords'
    ]);
    console.log("Loaded settings:", result);
    

    settings.apiKey = result.apiKey || '';
    settings.defaultPrompt = result.defaultPrompt || 'Detect the language of the viewer comment and reply thoughtfully in the same language. Respond naturally and warmly, avoiding overwhelming or too many questions. You can include a friendly comment or one gentle follow-up question to engage the viewer. Be neutral and avoid offense.';
    settings.replyDelay = result.replyDelay || 2;
    settings.maxReplies = result.maxReplies || 50;
    settings.ignoreKeywords = result.ignoreKeywords || 'spam, bot, fake';
    isAutoReplyEnabled = result.isEnabled || false;

    console.log('Settings loaded:', settings);
    updateButtonsVisibility();
  } catch (error) {
    console.error('Error loading settings:', error);
  }
}
// Load settings khi script chạy
loadSettings();

// AI Reply function
async function generateAIReply(comment) {
  console.log("Generating AI reply for comment:", comment);
  
  let prompt = ` ${settings.defaultPrompt} Viewer comment: "${comment}"`;

  const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": settings.apiKey
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`API error: ${response.status} ${response.statusText}\n${errorText}`);
      return null;
    }

    const data = await response.json();
    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || null;
    return reply;
  } catch (err) {
    console.error("Network or API error:", err);
    return null;
  }
}

// Utils
function delay(ms) {
  return new Promise(res => setTimeout(res, ms));
}

function sendStatus(text) {
  console.log("[YT Auto Reply]", text);
  updateStatus(text);
}

// Kiểm tra đã trả lời
function isAlreadyReplied(commentContainer) {
  const replyRenderer = commentContainer.querySelector('ytd-comment-replies-renderer');
  if (replyRenderer && replyRenderer.querySelector('#content-text')) {
    return true;
  }

  const buttons = commentContainer.querySelectorAll('ytd-button-renderer button');
  for (const btn of buttons) {
    const txt = btn.innerText.trim().toLowerCase();
    if (txt.includes("edit reply") || txt.includes("chỉnh sửa phản hồi")) {
      return true;
    }
  }

  const meta = commentContainer.querySelector('#replies');
  if (meta && /1\s*(reply|phản hồi)/i.test(meta.innerText)) {
    return true;
  }

  return false;
}

// Tìm nút Reply
function findReplyButton(commentContainer) {
  return commentContainer.querySelector('button[aria-label*="Phản hồi"], button[aria-label*="Reply"]');
}

// Kiểm tra comment có nên bỏ qua không
function shouldIgnoreComment(commentText) {
  const ignoreKeywords = settings.ignoreKeywords?.toLowerCase().split(',').map(k => k.trim()) || [];
  const comment = commentText.toLowerCase();

  for (const keyword of ignoreKeywords) {
    if (keyword && comment.includes(keyword)) {
      return true;
    }
  }
  return false;
}

// Auto Reply toàn bộ
async function autoReplyAll() {
  if (isAutoReplyRunning) {
    isAutoReplyRunning = false;
    updateButtonText();
    sendStatus("Đã dừng auto reply!");
    return;
  }

  if (!settings.apiKey) {
    alert("⚠ Vui lòng cấu hình API Key trong Settings trước!");
    return;
  }

  isAutoReplyRunning = true;
  updateButtonText();

  sendStatus("Bắt đầu auto reply với AI...");
  const comments = [...document.querySelectorAll("#content-text")];
  let successCount = 0;
  let skippedCount = 0;

  for (const el of comments) {
    if (!isAutoReplyRunning) {
      sendStatus(`Đã dừng! Trả lời: ${successCount}, Bỏ qua: ${skippedCount}`);
      return;
    }

    if (successCount >= settings.maxReplies) {
      sendStatus(`Đã đạt giới hạn ${settings.maxReplies} replies!`);
      break;
    }

    const comment = el.innerText.trim();
    const commentContainer = el.closest("ytd-comment-thread-renderer");
    if (!commentContainer) continue;

    if (isAlreadyReplied(commentContainer)) {
      console.log("⏭ Bỏ qua (đã trả lời):", comment);
      skippedCount++;
      continue;
    }

    if (shouldIgnoreComment(comment)) {
      console.log("⏭ Bỏ qua (từ khóa ignore):", comment);
      skippedCount++;
      continue;
    }

    try {
      await sendReply(commentContainer, comment);
      successCount++;
      sendStatus(`Đang xử lý... Trả lời: ${successCount}, Bỏ qua: ${skippedCount}`);
    } catch (error) {
      console.error("Lỗi khi trả lời comment:", comment, error);
      skippedCount++;
    }

    // Delay với settings
    const delayTime = settings.replyDelay * 1000;
    for (let i = 0; i < delayTime / 100; i++) {
      if (!isAutoReplyRunning) break;
      await delay(100);
    }
  }

  isAutoReplyRunning = false;
  updateButtonText();
  sendStatus(`Hoàn tất auto reply! Đã trả lời: ${successCount}, Bỏ qua: ${skippedCount}`);
}

// Auto Reply 1 comment đang chọn
async function autoReplyCurrent() {
  if (!settings.apiKey) {
    alert("⚠ Vui lòng cấu hình API Key trong Settings trước!");
    return;
  }

  let focusedEl = document.activeElement;
  let commentContainer = focusedEl.closest?.("ytd-comment-thread-renderer");

  if (!commentContainer) {
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      commentContainer = sel.anchorNode.parentElement.closest("ytd-comment-thread-renderer");
    }
  }

  if (!commentContainer) {
    alert("⚠ Không tìm thấy comment đang chọn!");
    return;
  }

  const comment = commentContainer.querySelector("#content-text")?.innerText.trim();
  if (!comment) {
    alert("⚠ Không lấy được nội dung comment!");
    return;
  }

  if (isAlreadyReplied(commentContainer)) {
    alert("⚠ Comment này đã được trả lời rồi!");
    return;
  }

  if (shouldIgnoreComment(comment)) {
    alert("⚠ Comment này chứa từ khóa bỏ qua!");
    return;
  }

  try {
    await sendReply(commentContainer, comment);
    sendStatus("Đã trả lời comment đang chọn!");
  } catch (error) {
    alert("❌ Không thể kết nối API có thể bạn đã sai API Key hoặc API gặp lỗi!");
  }
}

// Gửi trả lời với AI
async function sendReply(commentContainer, commentText) {
  console.log("💬 Đang tạo AI reply cho comment:", commentText);
  updateStatus("Đang tạo câu trả lời AI...");

  // Tạo câu trả lời bằng AI hoặc dùng default message
  const aiReply = settings.apiKey ?
    await generateAIReply(commentText) :
    null;

  const replyButton = findReplyButton(commentContainer);
  if (replyButton) {
    replyButton.click();
    await delay(500);
  } else {
    throw new Error("Không tìm thấy nút Reply");
  }

  let replyBox = commentContainer.querySelector('div[contenteditable="true"]');
  if (!replyBox) {
    replyBox = [...commentContainer.querySelectorAll('div[contenteditable="true"]')]
      .find(box => box.offsetParent !== null);
  }

  if (replyBox) {
    replyBox.focus();
    replyBox.innerText = aiReply;
    replyBox.dispatchEvent(new Event("input", { bubbles: true }));
    await delay(500);

    const submitBtn = commentContainer.querySelector("ytd-button-renderer#submit-button button");
    if (submitBtn && !submitBtn.disabled) {
      submitBtn.click();
      console.log("✅ Đã gửi reply:", aiReply);
      updateStatus("Đã gửi trả lời thành công!");
      return true;
    } else {
      throw new Error("Không tìm thấy nút Submit hoặc nút bị vô hiệu hóa");
    }
  } else {
    throw new Error("Không tìm thấy ô nhập reply");
  }
}

// Cập nhật trạng thái trên UI
function updateStatus(message) {
  const statusEl = document.getElementById("yt-auto-reply-status");
  if (statusEl) {
    statusEl.innerText = message;
    statusEl.style.opacity = "1";
    statusEl.style.backgroundColor = "green";
    setTimeout(() => {
      statusEl.style.opacity = "0";
    }, 3000);
  }
}

// Listen messages từ popup
if (typeof chrome !== 'undefined' && chrome.runtime) {
  chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action === 'replyAll') {
      // Load settings mới nhất từ popup
      settings = request.settings || settings;
      autoReplyAll();
      sendResponse({ status: 'started replyAll' });
    } else if (request.action === 'replyCurrent') {
      // Load settings mới nhất từ popup
      settings = request.settings || settings;
      autoReplyCurrent();
      sendResponse({ status: 'started replyCurrent' });
    }
  });
}

// Cập nhật text của button
function updateButtonText() {
  const btnAll = document.getElementById("yt-auto-reply-btn");
  if (btnAll) {
    if (isAutoReplyRunning) {
      btnAll.innerHTML = "⏹️ Stop Reply<br><small>Click to stop</small>";
      btnAll.style.background = "linear-gradient(135deg, #f56565, #fc8181)";
    } else {
      btnAll.innerHTML = "🤖 Auto Reply All<br><small>AI Powered</small>";
      btnAll.style.background = "linear-gradient(135deg, #ff4d4f, #ff7875)";
    }
  }
}

// Cập nhật hiển thị buttons
function updateButtonsVisibility() {
  const btnAll = document.getElementById("yt-auto-reply-btn");
  const btnOne = document.getElementById("yt-auto-reply-one-btn");
  const statusEl = document.getElementById("yt-auto-reply-status");

  if (isAutoReplyEnabled) {
    if (btnAll) btnAll.style.display = "block";
    if (btnOne) btnOne.style.display = "block";
    if (statusEl) statusEl.style.display = "block";
    updateButtonText();
  } else {
    if (btnAll) btnAll.style.display = "none";
    if (btnOne) btnOne.style.display = "none";
    if (statusEl) statusEl.style.display = "none";
  }
}

// Listen cho storage changes
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local') {
    loadSettings();
  }
});

// Tạo nút và UI elements trên giao diện
if (!document.getElementById("yt-auto-reply-btn")) {
  // Nút auto reply toàn bộ
  const btnAll = document.createElement("button");
  btnAll.id = "yt-auto-reply-btn";
  btnAll.innerHTML = "🤖 Auto Reply All<br><small>AI Powered</small>";
  btnAll.style.cssText = `
    position: fixed;
    bottom: 120px;
    right: 20px;
    z-index: 9999;
    padding: 12px 18px;
    background: linear-gradient(135deg, #ff4d4f, #ff7875);
    color: #fff;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-weight: bold;
    box-shadow: 0 4px 12px rgba(255, 77, 79, 0.3);
    transition: all 0.3s ease;
    display: none;
    text-align: center;
    line-height: 1.2;
  `;
  btnAll.onmouseover = () => btnAll.style.transform = "translateY(-2px)";
  btnAll.onmouseout = () => btnAll.style.transform = "translateY(0)";
  btnAll.onclick = autoReplyAll;

  // Nút auto reply 1 comment đang chọn
  const btnOne = document.createElement("button");
  btnOne.id = "yt-auto-reply-one-btn";
  btnOne.innerHTML = "💬 Reply Current<br><small>AI Generated</small>";
  btnOne.style.cssText = `
    position: fixed;
    bottom: 60px;
    right: 20px;
    z-index: 9999;
    padding: 12px 18px;
    background: linear-gradient(135deg, #4caf50, #66bb6a);
    color: #fff;
    border: none;
    border-radius: 8px;
    cursor: pointer;
    font-weight: bold;
    box-shadow: 0 4px 12px rgba(76, 175, 80, 0.3);
    transition: all 0.3s ease;
    display: none;
    text-align: center;
    line-height: 1.2;
  `;
  btnOne.onmouseover = () => btnOne.style.transform = "translateY(-2px)";
  btnOne.onmouseout = () => btnOne.style.transform = "translateY(0)";
  btnOne.onclick = autoReplyCurrent;

  // Element hiển thị trạng thái
  const statusEl = document.createElement("div");
  statusEl.id = "yt-auto-reply-status";
  statusEl.style.cssText = `
    position: fixed;
    bottom: 180px;
    right: 20px;
    z-index: 9999;
    padding: 10px 15px;
    background: rgba(0, 0, 0, 0.8);
    color: #fff;
    border-radius: 5px;
    font-size: 12px;
    max-width: 200px;
    text-align: center;
    opacity: 0;
    transition: opacity 0.3s ease;
    display: none;
  `;

  document.body.appendChild(btnAll);
  document.body.appendChild(btnOne);
  document.body.appendChild(statusEl);
}

