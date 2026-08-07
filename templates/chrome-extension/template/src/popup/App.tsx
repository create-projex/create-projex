import { createRoot } from "react-dom/client";

function Popup() {
  return (
    <div style={{ padding: "16px" }}>
      <h1 style={{ fontSize: "18px", fontWeight: 600, margin: "0 0 8px" }}>
        {{extensionName}}
      </h1>
      <p style={{ fontSize: "14px", color: "#666", margin: 0 }}>
        {{description}}
      </p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Popup />);
