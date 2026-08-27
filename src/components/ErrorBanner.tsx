import { strings } from '../lib/i18n';

import './ErrorBanner.css';

interface ErrorBannerProps {
  message: string;
  onDismiss: () => void;
}

export function ErrorBanner({ message, onDismiss }: ErrorBannerProps) {
  return (
    <div className="error-banner" role="alert">
      <span className="error-banner__message">{message}</span>
      <button type="button" className="error-banner__close" onClick={onDismiss}>
        {strings.close}
      </button>
    </div>
  );
}
