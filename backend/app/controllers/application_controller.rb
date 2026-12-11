class ApplicationController < ActionController::API
  # Handlers declared later win, so the most generic ones come first.
  # Last resort: unexpected errors keep the same JSON error shape.
  rescue_from StandardError do |error|
    Rails.logger.error("[unexpected] #{error.class}: #{error.message}\n#{error.backtrace&.first(5)&.join("\n")}")
    render_error(:internal_error, "Something went wrong. Please retry.", :internal_server_error)
  end

  rescue_from HttpJson::Error do |error|
    Rails.logger.error("[upstream] #{error.class}: #{error.message}")
    render_error(:upstream_error, "A price source is temporarily unavailable. Please retry.", :bad_gateway)
  end

  rescue_from HttpJson::RateLimited do |error|
    Rails.logger.warn("[upstream] #{error.message}")
    response.set_header("Retry-After", "5")
    render_error(:rate_limited, "Too many requests to a price source. Please retry in a few seconds.", :service_unavailable)
  end

  rescue_from HttpJson::Unauthorized do |error|
    Rails.logger.error("[upstream] #{error.message}")
    render_error(:upstream_unauthorized, "The CardTrader token was rejected. Check CARDTRADER_API_TOKEN.", :bad_gateway)
  end

  rescue_from HttpJson::NotFound do
    render_error(:not_found, "Card not found.", :not_found)
  end

  rescue_from CardtraderClient::NotConfigured do
    render_error(:cardtrader_not_configured, "CardTrader prices are disabled: no API token configured on the server.", :service_unavailable)
  end

  rescue_from ActionController::ParameterMissing do |error|
    render_error(:bad_request, error.message, :bad_request)
  end

  private

  def render_error(code, message, status)
    render json: { error: { code:, message: } }, status:
  end
end
