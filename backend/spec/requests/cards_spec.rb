require "rails_helper"

RSpec.describe "Cards API" do
  describe "GET /api/cards/autocomplete" do
    it "returns card names from Scryfall" do
      stub_request(:get, "https://api.scryfall.com/cards/autocomplete").with(query: { q: "sol r" })
        .to_return(status: 200, body: { data: [ "Sol Ring" ] }.to_json)

      get "/api/cards/autocomplete", params: { q: " sol r " }

      expect(response).to have_http_status(:ok)
      expect(response.parsed_body).to eq("data" => [ "Sol Ring" ])
    end

    it "skips Scryfall for queries shorter than two characters" do
      get "/api/cards/autocomplete", params: { q: "s" }
      expect(response.parsed_body).to eq("data" => [])
    end

    it "returns no suggestions for a missing, blank or non-string query" do
      [ {}, { q: "  " }, { q: [ "sol" ] } ].each do |params|
        get "/api/cards/autocomplete", params: params
        expect(response.parsed_body).to eq("data" => [])
      end
    end
  end

  describe "GET /api/cards" do
    before do
      stub_request(:get, "https://api.scryfall.com/cards/named").with(query: { fuzzy: "Sol Ring" })
        .to_return(json_response("scryfall_card"))
      stub_request(:get, %r{\Ahttps://api\.scryfall\.com/cards/search}).to_return(json_response("scryfall_prints"))
    end

    it "returns the card with its paper printings and Cardmarket reference prices" do
      get "/api/cards", params: { name: "Sol Ring" }

      card = response.parsed_body.fetch("data")
      expect(card).to include("name" => "Sol Ring", "image_url" => a_string_ending_with("sol-ring.jpg"))
      expect(card["prints"].size).to eq(2)
      expect(card["prints"].first).to include(
        "id" => FixtureHelpers::SCRYFALL_ID,
        "set_code" => "cmr",
        "cardmarket" => include("eur" => "1.20", "eur_foil" => "4.50", "url" => a_string_starting_with("https://www.cardmarket.com"))
      )
      expect(card["prints"].last["image_url"]).to end_with("face.jpg")
    end

    it "returns 404 for an unknown card" do
      stub_request(:get, "https://api.scryfall.com/cards/named").with(query: { fuzzy: "Nope" }).to_return(status: 404)
      get "/api/cards", params: { name: "Nope" }
      expect(response).to have_http_status(:not_found)
      expect(response.parsed_body.dig("error", "code")).to eq("not_found")
    end

    it "rejects a blank name" do
      get "/api/cards", params: { name: " " }
      expect(response).to have_http_status(:bad_request)
    end

    it "keeps the JSON error shape for unexpected failures" do
      stub_request(:get, "https://api.scryfall.com/cards/named").with(query: { fuzzy: "Sol Ring" })
        .to_return(status: 200, body: { name: "Sol Ring" }.to_json) # no prints_search_uri
      get "/api/cards", params: { name: "Sol Ring" }
      expect(response).to have_http_status(:internal_server_error)
      expect(response.parsed_body.dig("error", "code")).to eq("internal_error")
    end

    it "returns 502 when Scryfall is down" do
      stub_request(:get, "https://api.scryfall.com/cards/named").with(query: { fuzzy: "Sol Ring" }).to_return(status: 500)
      get "/api/cards", params: { name: "Sol Ring" }
      expect(response).to have_http_status(:bad_gateway)
    end
  end
end
