// Content script — runs in the context of web pages
console.log("{{extensionName}} content script loaded.");

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "PING") {
    sendResponse({ type: "PONG" });
  }
});
