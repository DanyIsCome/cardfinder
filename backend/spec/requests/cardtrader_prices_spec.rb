require "rails_helper"

RSpec.describe "CardTrader prices API" do
  let(:ct) { "https://api.cardtrader.com/api/v2" }
  let(:path) { "/api/prints/#{FixtureHelpers::SCRYFALL_ID}/cardtrader" }

  before do
    stub_request(:get, "https://api.scryfall.com/cards/#{FixtureHelpers::SCRYFALL_ID}").to_return(json_response("scryfall_card"))
    stub_request(:get, "#{ct}/expansions").to_return(json_response("cardtrader_expansions"))
    stub_request(:get, "#{ct}/blueprints/export").with(query: { expansion_id: "1001" }).to_return(json_response("cardtrader_blueprints"))
    stub_request(:get, "#{ct}/blueprints/export").with(query: { expansion_id: "1002" }).to_return(status: 200, body: "[]")
    stub_request(:get, "#{ct}/marketplace/products").with(query: { blueprint_id: "55" }).to_return(json_response("cardtrader_products"))
  end

  context "with a token configured" do
    before { with_cardtrader_token("server-secret") }

    it "returns the offer summary and a link to the CardTrader page" do
      get path

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body["data"]).to include(
        "blueprint_id" => 55,
        "url" => "https://www.cardtrader.com/cards/55",
        "currency" => "EUR",
        "offers_count" => 3
      )
    end

    it "filters the offers by language" do
      get path, params: { language: "en" }

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body.dig("data", "offers_count")).to eq(2)
      expect(response.parsed_body.dig("data", "cheapest", "language")).to eq("en")
    end

    it "rejects a malformed language" do
      get path, params: { language: "<script>" }
      expect(response).to have_http_status(:bad_request)
    end

    it "never exposes the token" do
      get path
      expect(response.body).not_to include("server-secret")
    end

    # An expected answer, not an error: a 404 would show up red in the browser console for every
    # printing the printings table asks about.
    it "returns data: null when the printing is not on CardTrader" do
      stub_request(:get, "#{ct}/blueprints/export").with(query: { expansion_id: "1001" }).to_return(status: 200, body: "[]")
      get path
      expect(response).to have_http_status(:ok)
      expect(response.parsed_body).to eq("data" => nil)
    end

    it "finds a printing whose blueprint has no scryfall_id through the Cardmarket id" do
      signet = "0539b83c-4459-41b5-a001-d15a1c9ddf23"
      stub_request(:get, "https://api.scryfall.com/cards/#{signet}").to_return(json_response("scryfall_card_arcane_signet"))
      stub_request(:get, "#{ct}/blueprints/export").with(query: { expansion_id: "3257" }).to_return(json_response("cardtrader_blueprints_cmm"))
      stub_request(:get, "#{ct}/marketplace/products").with(query: { blueprint_id: "252913" }).to_return(status: 200, body: "{}")

      get "/api/prints/#{signet}/cardtrader"

      expect(response.parsed_body.dig("data", "blueprint_id")).to eq(252913)
    end

    it "returns 503 with Retry-After when CardTrader rate limits us" do
      stub_request(:get, "#{ct}/marketplace/products").with(query: { blueprint_id: "55" }).to_return(status: 429)
      get path
      expect(response).to have_http_status(:service_unavailable)
      expect(response.headers["Retry-After"]).to eq("5")
    end
  end

  it "explains that CardTrader is disabled when no token is configured" do
    with_cardtrader_token(nil)
    get path
    expect(response).to have_http_status(:service_unavailable)
    expect(response.parsed_body.dig("error", "code")).to eq("cardtrader_not_configured")
  end

  it "rejects ids that are not UUIDs" do
    with_cardtrader_token
    get "/api/prints/not-a-uuid/cardtrader"
    expect(response).to have_http_status(:bad_request)
  end

  describe "cheapest offer only" do
    let(:cheapest_path) { "#{path}/cheapest" }

    before { with_cardtrader_token("server-secret") }

    it "returns the cheapest offer, its currency and a link" do
      get cheapest_path

      expect(response).to have_http_status(:ok)
      data = response.parsed_body["data"]
      expect(data.keys).to contain_exactly("url", "currency", "cheapest")
      expect(data).to include("url" => "https://www.cardtrader.com/cards/55", "currency" => "EUR")
      expect(data["cheapest"]).to include("price_cents", "condition", "language")
    end

    it "returns data: null when the printing is not on CardTrader" do
      stub_request(:get, "#{ct}/blueprints/export").with(query: { expansion_id: "1001" }).to_return(status: 200, body: "[]")
      get cheapest_path
      expect(response.parsed_body).to eq("data" => nil)
    end
  end
end
