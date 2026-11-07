import { Component } from "react";

// Catches a crash while a page is drawn and shows a message instead of a blank screen.
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="status status-error error-box" role="alert">
        <span>✗ Something went wrong while showing this page.</span>
        <button type="button" className="link-button" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    );
  }
}
