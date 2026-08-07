import { createRoot } from "react-dom/client";

function Options() {
  return (
    <div>
      <h1>{{extensionName}} — Settings</h1>
      <p>Add your extension settings here.</p>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Options />);
