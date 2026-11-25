import '@css/style.scss';

import App from '@js/App';
import Accordion from '@js/components/Accordion';
import Equinox from '@js/components/Equinox';
import Glow from '@js/components/Glow';
import Nav from '@js/components/Nav';
import TextSplit from '@js/components/TextSplit';
import Ticker from '@js/components/Ticker';

const start = () => {
    window.__APP__ = new App({
        accordion: Accordion,
        equinox: Equinox,
        glow: Glow,
        nav: Nav,
        textSplit: TextSplit,
        ticker: Ticker,
    });
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}

// Vite HMR
if (import.meta.hot) {
    import.meta.hot.accept();

    import.meta.hot.dispose(() => {
        window.__APP__?.destroy();
    });
}
