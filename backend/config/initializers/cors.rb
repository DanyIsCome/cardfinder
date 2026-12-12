# The frontend is served from a different origin (Vite on :5173), so the
# browser needs CORS headers. Only GET is exposed: the API is read-only.
# FRONTEND_ORIGIN is a comma-separated list: localhost and 127.0.0.1 are
# different origins to the browser, so both are allowed by default.
Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    origins(*ENV.fetch("FRONTEND_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173").split(",").map(&:strip))
    resource "/api/*", headers: :any, methods: %i[get options]
  end
end
