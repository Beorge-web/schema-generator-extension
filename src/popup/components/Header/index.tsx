import type { ComponentChildren } from 'preact';
import type { ViewMode } from '../../types/common';
import './styles.css';

type Props = { viewMode: ViewMode; onViewModeChange: (mode: ViewMode) => void; children?: ComponentChildren };

export function Header({ viewMode, onViewModeChange, children }: Props) {
  return <header class="header">
    <nav class="view-mode-tabs" aria-label="Workspace">
      <button aria-selected={viewMode === 'custom'} class="view-mode-tab" onClick={() => onViewModeChange('custom')}>JSON Studio</button>
      <button aria-selected={viewMode === 'monitor'} class="view-mode-tab" onClick={() => onViewModeChange('monitor')}>Network</button>
    </nav>
    <div class="header-actions">{children}</div>
    <button class="close-button" onClick={() => window.close()} aria-label="Close popup">×</button>
  </header>;
}
