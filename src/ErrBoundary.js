import React from "react";

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, errorMessage: "" };
    }

    static getDerivedStateFromError(error) {
        return {
            hasError: true,
            errorMessage: error?.message || "An unexpected error occurred.",
        };
    }

    componentDidCatch(error, errorInfo) {
        console.error("Auction app error caught by ErrorBoundary:", error, errorInfo);
    }

    handleRecover = () => {
        this.setState({ hasError: false, errorMessage: "" });
    };

    handleReload = () => {
        window.location.reload();
    };

    render() {
        if (this.state.hasError) {
            return (
                <div
                    className="d-flex flex-column justify-content-center align-items-center text-center p-5"
                    style={{
                        minHeight: "100vh",
                        background: "var(--bg-deep, #f4f7fb)",
                        color: "var(--text-primary, #0f172a)",
                    }}
                >
                    <h1 className="mb-3">Something went wrong</h1>
                    <p className="mb-4 opacity-75">{this.state.errorMessage}</p>
                    <div className="d-flex gap-3">
                        <button
                            type="button"
                            className="btn btn-primary btn-lg"
                            onClick={this.handleRecover}
                        >
                            Try Recovering
                        </button>
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-lg"
                            onClick={this.handleReload}
                        >
                            Reload App
                        </button>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
