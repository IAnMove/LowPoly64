// The render loop otherwise runs continuously while these tests wait for
// HTTP/WS traffic. Explicit previews and exports still render synchronously.
export async function limitSoftwareRendering(page) {
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => window.setTimeout(() => next(callback), 170);
    window.cancelAnimationFrame = handle => window.clearTimeout(handle);
  });
}
