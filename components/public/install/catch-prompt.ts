/**
 * Chrome, Edge and Samsung's browser can put the app on the phone themselves.
 * They offer it once, often before our own code has arrived, so this is written
 * into the page. It holds on to the offer until somebody taps our button.
 */
export const catchInstallPrompt = `addEventListener("beforeinstallprompt", function (event) {
  event.preventDefault()
  window.askToInstall = event
  dispatchEvent(new Event("askable"))
})`
