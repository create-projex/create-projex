chrome.runtime.onInstalled.addListener(() => {
  console.log("{{extensionName}} installed.");
});

chrome.action.onClicked.addListener((_tab) => {
  // Handle toolbar icon click (only fires if no default_popup is set)
});
