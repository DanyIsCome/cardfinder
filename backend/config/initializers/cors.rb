# The frontend is served from a different origin (Vite on :5173), so the
# browser needs CORS headers. Only GET is exposed: the API is read-only.
Rails.application.config.middleware.insert_before 0, Rack::Cors do
  allow do
    origins ENV.fetch("FRONTEND_ORIGIN", "http://localhost:5173")
    resource "/api/*", headers: :any, methods: %i[get options]
  end
end
