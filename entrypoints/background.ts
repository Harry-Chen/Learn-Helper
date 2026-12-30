const open = async () => {
  const url = browser.runtime.getURL('/index.html');
  const [tab] = await browser.tabs.query({ url });
  if (tab) {
    await browser.tabs.update(tab.id, { active: true });
  } else {
    await browser.tabs.create({ url });
  }
};

export default defineBackground({
  type: 'module',
  main() {
    if (!browser.action.onClicked.hasListener(open)) {
      browser.action.onClicked.addListener(open);
    }
  },
});
