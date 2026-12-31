mod spa;

use axum::Router;
use axum::http::HeaderValue;
use axum::http::header::{CONTENT_SECURITY_POLICY, HeaderName, REFERRER_POLICY, X_CONTENT_TYPE_OPTIONS};
use axum::routing::get;
use tower_http::compression::CompressionLayer;
use tower_http::set_header::SetResponseHeaderLayer;
use tower_http::trace::TraceLayer;

/// Models are fetched by the browser from Hugging Face, which redirects to its CDN on hf.co.
const CSP: &str = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; \
    img-src 'self' data:; media-src 'self' blob:; font-src 'self' data:; worker-src 'self'; \
    connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co; \
    frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

fn router() -> Router {
    let header = |name, value| SetResponseHeaderLayer::overriding(name, HeaderValue::from_static(value));
    Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .fallback(spa::serve)
        .layer(CompressionLayer::new())
        // The page must be cross-origin isolated for WebAssembly threads; its workers need the same headers.
        .layer(header(HeaderName::from_static("cross-origin-opener-policy"), "same-origin"))
        .layer(header(HeaderName::from_static("cross-origin-embedder-policy"), "require-corp"))
        .layer(header(HeaderName::from_static("permissions-policy"), "microphone=(self)"))
        .layer(header(CONTENT_SECURITY_POLICY, CSP))
        .layer(header(X_CONTENT_TYPE_OPTIONS, "nosniff"))
        .layer(header(REFERRER_POLICY, "no-referrer"))
        .layer(TraceLayer::new_for_http())
}

async fn shutdown_signal() {
    let ctrl_c = async { tokio::signal::ctrl_c().await.expect("ctrl-c handler") };
    let mut term = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()).expect("SIGTERM handler");
    tokio::select! {
        _ = ctrl_c => {},
        _ = term.recv() => {},
    }
}

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
        .init();
    let port = std::env::var("PORT").unwrap_or_else(|_| "3000".into());
    let address = format!("0.0.0.0:{port}");
    let listener = tokio::net::TcpListener::bind(&address).await.expect("bind port");
    tracing::info!("listening on {address}");
    axum::serve(listener, router()).with_graceful_shutdown(shutdown_signal()).await.expect("server");
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    async fn get(path: &str) -> axum::response::Response {
        super::router().oneshot(Request::get(path).body(Body::empty()).unwrap()).await.unwrap()
    }

    #[tokio::test]
    async fn every_page_is_cross_origin_isolated() {
        for path in ["/", "/languages"] {
            let response = get(path).await;
            assert_eq!(response.headers()["cross-origin-opener-policy"], "same-origin");
            assert_eq!(response.headers()["cross-origin-embedder-policy"], "require-corp");
        }
    }

    #[tokio::test]
    async fn a_missing_asset_is_not_the_page() {
        assert_eq!(get("/assets/gone.js").await.status(), StatusCode::NOT_FOUND);
    }
}
