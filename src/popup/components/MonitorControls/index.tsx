/** @jsxImportSource preact */
import "./styles.css";

type MonitorControlsProps = {
  isMonitoring: boolean;
  hasRequests: boolean;
  disabled: boolean;
  onStartMonitoring: () => void;
  onStopMonitoring: () => void;
  onClearRequests: () => void;
};

export function MonitorControls({
  isMonitoring,
  hasRequests,
  disabled,
  onStartMonitoring,
  onStopMonitoring,
  onClearRequests
}: MonitorControlsProps) {
  return (
    <div class="controls">
      <button
        class="button"
        onClick={onStartMonitoring}
        disabled={disabled || isMonitoring}
      >
        Start Monitoring
      </button>
      <button
        class="button"
        onClick={onStopMonitoring}
        disabled={disabled || !isMonitoring}
      >
        Stop Monitoring
      </button>
      <button
        class="button"
        onClick={onClearRequests}
        disabled={disabled || !hasRequests}
      >
        Clear Requests
      </button>
    </div>
  );
}
