# CORS is off by default: the frontend reaches the API through a same-origin proxy
# (Vite in development, nginx in production), so the browser never needs it.
#
# Set FRONTEND_ORIGIN only when the browser calls the API on another URL, for example
# a frontend on https://cardfinder.com and the API on https://be.cardfinder.com
# (the frontend is then built with VITE_API_URL=https://be.cardfinder.com).
# It is a comma-separated list of exact origins; nothing else is allowed.
module ApiCors
  def self.allowed_origins(value)
    value.to_s.split(",").map(&:strip).reject(&:empty?)
  end

  # Read-only API: GET (and the OPTIONS preflight) on /api only.
  def self.configure(cors, allowed)
    cors.allow do
      origins(*allowed)
      resource "/api/*", headers: :any, methods: %i[get options]
    end
  end
end

allowed = ApiCors.allowed_origins(ENV["FRONTEND_ORIGIN"])
if allowed.any?
  Rails.application.config.middleware.insert_before 0, Rack::Cors do |cors|
    ApiCors.configure(cors, allowed)
  end
end
