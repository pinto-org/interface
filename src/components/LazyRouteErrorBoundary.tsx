import { isStaleChunkError, isStaleChunkReloadPending } from "@/utils/error";
import { Component, type ReactNode } from "react";

interface LazyRouteErrorBoundaryProps {
  children?: ReactNode;
  onReload?: () => void;
}

interface LazyRouteErrorBoundaryState {
  hasError: boolean;
  isChunkError: boolean;
}

/**
 * Prevents lazy route import failures (e.g. a persistently missing chunk after a deploy or
 * a browser with restricted sessionStorage) from leaving users on a blank page.
 */
export default class LazyRouteErrorBoundary extends Component<
  LazyRouteErrorBoundaryProps,
  LazyRouteErrorBoundaryState
> {
  state: LazyRouteErrorBoundaryState = {
    hasError: false,
    isChunkError: false,
  };

  static getDerivedStateFromError(error: unknown): LazyRouteErrorBoundaryState {
    return {
      hasError: true,
      isChunkError: isStaleChunkError(error),
    };
  }

  handleReload = () => {
    if (this.props.onReload) {
      this.props.onReload();
      return;
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    // If an automatic stale-chunk reload is already underway, avoid flashing an error screen.
    if (isStaleChunkReloadPending()) {
      return <div className="h-screen w-screen" />;
    }

    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center px-4">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-2xl border border-pinto-gray-2 bg-white p-6 text-center shadow-sm">
          <div className="text-lg font-medium text-pinto-primary">
            {this.state.isChunkError ? "A new version of Pinto is available" : "Unable to load this page"}
          </div>
          <p className="text-sm text-pinto-gray-4">
            {this.state.isChunkError
              ? "Please reload the page to fetch the latest application files."
              : "Something went wrong while loading this page. Try reloading to recover."}
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="rounded-xl bg-pinto-green-4 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-pinto-green-3"
          >
            Reload Page
          </button>
        </div>
      </div>
    );
  }
}
