import { createRoot } from 'react-dom/client';

import { ErrorBoundary } from '@/components/error-boundary';

import './index.css';

// Load application modules inside a guarded startup so configuration failures
// cannot leave the page silently blank.
async function start() {
  const { default: App } = await import("./App");
  createRoot(document.getElementById('root')!, {
    // Keeps caught errors off reportError(), which would raise the dev overlay.
    onCaughtError: (error, errorInfo) => {
      console.error(error, errorInfo.componentStack);
    },
  }).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}

void start().catch((error: unknown) => {
  console.error("Application startup failed", error);
  const root = document.getElementById("root");
  if (!root) return;
  const panel = document.createElement("main");
  panel.style.cssText = "max-width:560px;margin:12vh auto;padding:32px;font-family:system-ui,sans-serif;line-height:1.6;color:#333";
  const heading = document.createElement("h1");
  heading.textContent = "Application temporarily unavailable";
  const message = document.createElement("p");
  message.textContent = "The application could not start. Please try again later or contact the site administrator.";
  panel.append(heading, message);
  root.replaceChildren(panel);
});
