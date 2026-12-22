// A test companion accepts its own token as the key of a paired browser.
export const pairPage = (page, token) => page.addInitScript(
  key => localStorage.setItem('retrovisor.companion.key.v1', key), token);
