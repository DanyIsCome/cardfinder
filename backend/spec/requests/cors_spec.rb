require "rails_helper"

RSpec.describe "CORS", type: :request do
  def preflight(origin)
    process :options, "/api/cards/autocomplete",
      headers: { "Origin" => origin, "Access-Control-Request-Method" => "GET" }
  end

  it "allows the frontend on localhost and on 127.0.0.1" do
    %w[http://localhost:5173 http://127.0.0.1:5173].each do |origin|
      preflight(origin)
      expect(response.headers["Access-Control-Allow-Origin"]).to eq(origin)
    end
  end

  it "does not allow other origins" do
    preflight("http://evil.example")
    expect(response.headers["Access-Control-Allow-Origin"]).to be_nil
  end
end
