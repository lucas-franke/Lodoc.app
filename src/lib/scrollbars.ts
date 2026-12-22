/**
 * Marks the page where the browser's scroll bars take up room, so styles/scrollbars.css draws them. Bars that lie over
 * the content (phones, a Mac with a trackpad) stay the system's: drawn ones would always show and push the content
 * aside. The website does the same before its first paint (site/src/layouts/Base.astro).
 */
export function markScrollbars() {
  const root = document.documentElement
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;visibility:hidden;width:100px;overflow-y:scroll'
  root.append(probe)
  if (probe.offsetWidth > probe.clientWidth) root.dataset.scrollbars = 'styled'
  probe.remove()
}
