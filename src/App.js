import { useEffect, useState } from "react";
import "./App.css";
import PlayerCard from "./PlayerTemplate";
import TeamButtons from "./TeamButtons";
import { store } from "./store";
import { Provider } from "react-redux";
import "bootstrap/dist/css/bootstrap.min.css";
import ErrorBoundary from "./ErrBoundary";
import ApiCalls from "./ApiCalls";

export const THEME_STORAGE_KEY = "auction_app_theme";

const getInitialTheme = () => {
    try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        return stored === "dark" ? "dark" : "light";
    } catch {
        return "light";
    }
};

const SunIcon = () => (
    <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="m4.93 4.93 1.41 1.41" />
        <path d="m17.66 17.66 1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="m6.34 17.66-1.41 1.41" />
        <path d="m19.07 4.93-1.41 1.41" />
    </svg>
);

const MoonIcon = () => (
    <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
    </svg>
);

function App({ customStore = store }) {
    const [theme, setTheme] = useState(getInitialTheme);

    useEffect(() => {
        document.documentElement.setAttribute("data-theme", theme);
    }, [theme]);

    const handleToggleTheme = () => {
        const nextTheme = theme === "light" ? "dark" : "light";
        document.documentElement.setAttribute("data-theme", nextTheme);
        setTheme(nextTheme);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
        } catch {
            // Ignore storage errors (e.g., private browsing quota)
        }
    };

    const isDark = theme === "dark";

    return (
        <ErrorBoundary>
            <Provider store={customStore}>
                <div className="App" data-theme={theme}>
                    <ApiCalls />
                    <div className="page-c">
                        <PlayerCard />
                        <TeamButtons />
                    </div>
                    <button
                        type="button"
                        className="theme-toggle-btn"
                        onClick={handleToggleTheme}
                        aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
                        aria-pressed={isDark}
                        title={isDark ? "Switch to Light Theme" : "Switch to Dark Theme"}
                    >
                        <span className="theme-toggle-icon">
                            {isDark ? <SunIcon /> : <MoonIcon />}
                        </span>
                        <span className="theme-toggle-label">
                            {isDark ? "Light" : "Dark"}
                        </span>
                    </button>
                </div>
            </Provider>
        </ErrorBoundary>
    );
}

export default App;
