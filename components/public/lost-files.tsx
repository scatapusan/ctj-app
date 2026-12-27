/**
 * For a page that arrives with a piece missing. On weak signal one of its files
 * can get lost, and then nothing on it ever works and nothing says so: the
 * buttons stay gray, and Messenger's own browser hides reload in a menu.
 *
 * None of this can count on something being downloaded. The bar comes with the
 * page, hidden. What shows it is written into the page too, ahead of the files it
 * watches, in old JavaScript because the phone that needs it may be old as well.
 *
 * It shows when a file of ours fails, or when twelve seconds have passed, and
 * only while something is marked as still loading (see still-loading.tsx).
 * Without its stylesheet a page works, but it looks broken, so that never counts
 * as loaded.
 */
export const watchForLostFiles = `(function () {
  var lost = false
  function show() {
    var bar = document.getElementById("lost-files")
    if (bar && document.querySelector("[data-still-loading]")) bar.hidden = false
  }
  addEventListener("error", function (event) {
    var file = event.target
    var style = file.rel === "stylesheet"
    if ((!style && file.tagName !== "SCRIPT") || (file.src || file.href).indexOf("/_next/") < 0) return
    if (style) document.documentElement.setAttribute("data-still-loading", "")
    lost = true
    show()
  }, true)
  addEventListener("DOMContentLoaded", function () {
    if (lost) show()
    setTimeout(show, 12000)
  })
})()`

/** Takes its own space at the top, so it never lies over a button. */
export function LostFilesBar() {
  return (
    // Showing it before the page wakes up is the point, so the server's version won't match.
    <div id="lost-files" hidden suppressHydrationWarning className="sticky top-0 z-[60] print:hidden">
      <p role="alert" className="on-ink flex items-center justify-between gap-3 bg-foreground px-4 text-[0.9375rem] font-bold leading-snug text-background">
        This page didn&apos;t load all the way.{" "}
        {/* This same address. */}
        <a href="" className="inline-flex min-h-12 items-center text-base font-extrabold text-primary underline underline-offset-4">
          Reload
        </a>
      </p>
    </div>
  )
}
