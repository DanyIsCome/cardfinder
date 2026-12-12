require "rails_helper"

RSpec.describe "Cross-origin requests" do
  # Default setup: the frontend reaches the API through a same-origin proxy
  # (Vite in development, nginx in production), so CORS stays off.
  it "sends no CORS headers when FRONTEND_ORIGIN is not set", type: :request do
    get "/api/prints/not-a-uuid/cardtrader", headers: { "Origin" => "https://cardfinder.com" }

    expect(response.headers["Access-Control-Allow-Origin"]).to be_nil
  end

  # Split deployment: frontend and API on different URLs, e.g. https://cardfinder.com
  # calling https://be.cardfinder.com directly. The same rules the initializer installs.
  describe ApiCors do
    let(:allowed) { described_class.allowed_origins(" https://cardfinder.com, https://www.cardfinder.com ,") }
    let(:app) do
      rules = allowed
      Rack::Cors.new(->(_env) { [ 200, {}, [ "ok" ] ] }) { |cors| ApiCors.configure(cors, rules) }
    end

    def request_from(origin, path: "/api/cards")
      Rack::MockRequest.new(app).get(path, "HTTP_ORIGIN" => origin)
    end

    it "reads a comma-separated list of exact origins, ignoring blanks" do
      expect(allowed).to eq(%w[https://cardfinder.com https://www.cardfinder.com])
      expect(described_class.allowed_origins(nil)).to eq([])
    end

    it "allows the configured frontend origins on the API" do
      expect(request_from("https://cardfinder.com").headers["access-control-allow-origin"]).to eq("https://cardfinder.com")
    end

    it "rejects any other origin" do
      expect(request_from("https://evil.example").headers["access-control-allow-origin"]).to be_nil
    end

    it "covers only the API paths" do
      expect(request_from("https://cardfinder.com", path: "/up").headers["access-control-allow-origin"]).to be_nil
    end
  end
end
