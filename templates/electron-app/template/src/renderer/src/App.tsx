export default function App() {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100vh", gap: "12px" }}>
      <h1 style={{ fontSize: "32px", fontWeight: 700 }}>{{appName}}</h1>
      <p style={{ color: "#6b7280", fontSize: "16px" }}>{{description}}</p>
    </div>
  );
}
