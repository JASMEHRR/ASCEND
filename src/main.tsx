import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { DialogProvider } from './context/DialogContext';
import { LaunchStateProvider } from './features/launch/LaunchStateContext';
import { JarvisProvider } from './features/jarvis/engine/JarvisProvider';
import { ObsidianProvider } from './features/obsidian/ObsidianContext';
import { RemindersProvider } from './features/reminders/RemindersContext';
import { KiteProvider } from './features/kite/KiteContext';
import { GoogleProvider } from './features/google/GoogleContext';
import { PlanningProvider } from './features/planning/PlanningContext';
import { ArenaProvider } from './features/arena/ArenaContext';
import { reloadForUpdate } from './components/PageBoundary';
import './index.css';

// A tab left open across a deploy asks for page files the new build no longer
// has; reload onto the new build instead of failing (see PageBoundary).
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForUpdate()) event.preventDefault();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <LaunchStateProvider>
        <DialogProvider>
          <ObsidianProvider>
            <RemindersProvider>
              <KiteProvider>
                <GoogleProvider>
                  <JarvisProvider>
                    <PlanningProvider>
                      <ArenaProvider>
                        <App />
                      </ArenaProvider>
                    </PlanningProvider>
                  </JarvisProvider>
                </GoogleProvider>
              </KiteProvider>
            </RemindersProvider>
          </ObsidianProvider>
        </DialogProvider>
          </LaunchStateProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  </StrictMode>,
);
