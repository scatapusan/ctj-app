"use client"

/** The last resort, when even the layout failed. Its own styles: ours may be what's missing. */
export default function GlobalError() {
  return (
    <html lang="en-PH">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeContent: "center",
          gap: 16,
          padding: 24,
          fontFamily: "system-ui, sans-serif",
          background: "#FFFDF6",
          color: "#1F2B4D",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 28 }}>Naku, that didn&apos;t load.</h1>
        <p style={{ margin: 0 }}>It&apos;s usually weak signal. Please try again.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            minHeight: 52,
            border: "2px solid #1F2B4D",
            borderRadius: 999,
            background: "#FFC53D",
            color: "#1F2B4D",
            fontSize: 18,
            fontWeight: 800,
          }}
        >
          Try again
        </button>
      </body>
    </html>
  )
}
