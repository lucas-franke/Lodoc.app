// Small looks shown inside a page ([data-look] with data-follow-page: the theme picker's tiles, the appearance demo):
// in the page's light or dark and its contrast, whenever those change (scripts/theme.ts and the app's applyAppearance
// set them on <html>).
const page = document.documentElement
const follow = () => {
  for (const el of document.querySelectorAll<HTMLElement>('[data-follow-page]')) {
    el.classList.toggle('dark', page.classList.contains('dark'))
    el.dataset.contrast = page.dataset.contrast
  }
}
follow()
new MutationObserver(follow).observe(page, { attributes: true, attributeFilter: ['class', 'data-contrast'] })
