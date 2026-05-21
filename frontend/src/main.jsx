import './react-dom-safety-guard.js';
import React from 'react';
import ReactDOM from 'react-dom/client';
import './auto-refresh-on-update.js';
import './select-and-screen-persistence.js';
import './activity-notification-poller.js';
import './room-api-socket-bridge.js';
import './folder-deeplink-opener.js';
import './persistent-folder-deeplink.js';
import './trade-buy-offer-alerts.js';
import './persistent-auction-alerts.js';
import './bulk-select-event-guard.js';
import './auction-first-bid-minimum-hotfix.js';
import './admin-test-view-mode.js';
import App from './App.jsx';
import AppErrorBoundary from './components/AppErrorBoundary.jsx';
import './styles.css';
import './folder-trade-player-hotfix.css';
import './dashboard-faq-topbar-hotfix.css';
import './auction-rewrite-v2.css';
import './inventory-escrow-controls.css';
import './persistent-auction-alerts.css';
import './admin-economy-testview.css';
import './admin-modern-panel.css';
import './admin-test-view-mode.css';
import './folder-export-actions.css';
import './folder-tools-modern.css';
import './inventory-modern-popout.css';
import './folder-animations-clean.css';
import './buy-offer-v2.css';
import './dashboard-trade-badge.css';
import './public-bazaar-route.css';
import './notifications-modern.css';
import './activity-center.css';
import './modern-font.css';
import './velktrade-theme.css';
import './activity-center-position-hotfix.css';
import './item-hover-price-stability.css';
import './offline-trade-modern.css';
import './trade-click-hotfix.js';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
);
