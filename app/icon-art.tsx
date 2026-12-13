// Shared drawing for the app icons: a gold "LV" badge with an XP bar, on the site's dark background.
export function IconArt({ size }: { size: number }) {
  const u = size / 100;
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(160deg, #2b2457 0%, #0d1020 70%)",
      }}
    >
      <div style={{ display: "flex", fontSize: 44 * u, fontWeight: 900, color: "#fbbf24", letterSpacing: -2 * u }}>LV</div>
      <div style={{ display: "flex", width: 56 * u, height: 8 * u, borderRadius: 4 * u, background: "#2a3260", marginTop: 4 * u }}>
        <div style={{ display: "flex", width: "68%", height: "100%", borderRadius: 4 * u, background: "#8b5cf6" }} />
      </div>
    </div>
  );
}
