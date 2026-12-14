require "rails_helper"

RSpec.describe CardtraderClient do
  let(:base) { "https://api.cardtrader.com/api/v2" }
  let(:client) { described_class.new(token: "secret-token") }

  before do
    stub_request(:get, "#{base}/expansions").to_return(json_response("cardtrader_expansions"))
    stub_request(:get, "#{base}/blueprints/export").with(query: { expansion_id: "1001" })
      .to_return(json_response("cardtrader_blueprints"))
    stub_request(:get, "#{base}/blueprints/export").with(query: { expansion_id: "1002" })
      .to_return(json_response("cardtrader_blueprints_collectors"))
  end

  it "refuses to start without a token" do
    expect { described_class.new(token: "") }.to raise_error(described_class::NotConfigured)
  end

  describe "#blueprint_id_for" do
    it "finds the blueprint through the Magic expansion with the same set code" do
      expect(client.blueprint_id_for(scryfall_id: FixtureHelpers::SCRYFALL_ID, set_code: "CMR")).to eq(55)
    end

    it "sends the token as a Bearer header" do
      client.blueprint_id_for(scryfall_id: FixtureHelpers::SCRYFALL_ID, set_code: "cmr")
      expect(a_request(:get, "#{base}/expansions").with(headers: { "Authorization" => "Bearer secret-token" })).to have_been_made
    end

    it "finds printings that CardTrader files under a sibling expansion (e.g. ccmr for collectors)" do
      collector_print = "33333333-2222-3333-4444-555555555555"
      expect(client.blueprint_id_for(scryfall_id: collector_print, set_code: "cmr")).to eq(77)
    end

    it "checks the exact expansion first and stops at the first match" do
      client.blueprint_id_for(scryfall_id: FixtureHelpers::SCRYFALL_ID, set_code: "cmr")
      expect(a_request(:get, "#{base}/blueprints/export").with(query: { expansion_id: "1002" })).not_to have_been_made
    end

    it "returns nil when CardTrader has no matching expansion" do
      expect(client.blueprint_id_for(scryfall_id: FixtureHelpers::SCRYFALL_ID, set_code: "zzz")).to be_nil
    end

    it "returns nil when no blueprint has the scryfall_id" do
      expect(client.blueprint_id_for(scryfall_id: "00000000-0000-0000-0000-000000000000", set_code: "cmr")).to be_nil
    end

    # Real CardTrader data: blueprint 252913 (Arcane Signet, Commander Masters #367) has
    # scryfall_id: null, but carries its Cardmarket id and collector number.
    context "when the blueprint has no scryfall_id" do
      before do
        stub_request(:get, "#{base}/blueprints/export").with(query: { expansion_id: "3257" })
          .to_return(json_response("cardtrader_blueprints_cmm"))
      end

      let(:arcane_signet) do
        { scryfall_id: "0539b83c-4459-41b5-a001-d15a1c9ddf23", set_code: "cmm",
          cardmarket_id: 721741, collector_number: "367", name: "Arcane Signet" }
      end

      it "matches through the Cardmarket id" do
        expect(client.blueprint_id_for(**arcane_signet, collector_number: nil)).to eq(252913)
      end

      it "matches through collector number and name when Scryfall has no Cardmarket id" do
        expect(client.blueprint_id_for(**arcane_signet, cardmarket_id: nil)).to eq(252913)
      end

      it "matches a double-faced card by its front face name" do
        expect(client.blueprint_id_for(**arcane_signet, cardmarket_id: nil, name: "Arcane Signet // Back")).to eq(252913)
      end

      # Real data: CardTrader writes Foundations: Starter Collection #1 as "001".
      it "ignores leading zeros in collector numbers on both sides" do
        stub_request(:get, "#{base}/blueprints/export").with(query: { expansion_id: "3916" })
          .to_return(json_response("cardtrader_blueprints_fdns"))
        by_number = { scryfall_id: "00000000-0000-0000-0000-000000000000", cardmarket_id: nil, name: "Arcane Signet" }

        expect(client.blueprint_id_for(**by_number, set_code: "fdns", collector_number: "1")).to eq(308577)
        expect(client.blueprint_id_for(**by_number, set_code: "cmm", collector_number: "0367")).to eq(252913)
      end

      it "does not match a collector number whose name differs" do
        expect(client.blueprint_id_for(**arcane_signet, cardmarket_id: nil, name: "Sol Ring")).to be_nil
      end

      it "prefers the scryfall_id over the other keys" do
        sol_ring = "46ca0b66-a000-4483-b916-f5b89e710244"
        expect(client.blueprint_id_for(**arcane_signet, scryfall_id: sol_ring)).to eq(252826)
      end
    end

    it "caches the catalog between calls" do
      with_memory_cache
      2.times { client.blueprint_id_for(scryfall_id: FixtureHelpers::SCRYFALL_ID, set_code: "cmr") }
      expect(a_request(:get, "#{base}/expansions")).to have_been_made.once
    end
  end

  describe "#products" do
    def stub_products = stub_request(:get, "#{base}/marketplace/products").with(query: { blueprint_id: "55" })

    let!(:products_stub) { stub_products.to_return(json_response("cardtrader_products")) }

    it "returns the listings of the blueprint, throttled" do
      expect(client.products(55).size).to eq(5)
      expect(described_class::PRODUCTS_THROTTLE).to have_received(:wait)
    end

    it "serves repeated requests from the cache" do
      with_memory_cache
      2.times { client.products(55) }
      expect(products_stub).to have_been_requested.once
    end

    it "keeps the cheapest offer for an hour, after the full listings expire" do
      with_memory_cache
      cheapest = client.cheapest_offer(55)
      travel 30.minutes do
        expect(client.cheapest_offer(55)).to eq(cheapest)
      end
      expect(cheapest[:currency]).to eq("EUR")
      expect(cheapest[:cheapest]).to include(:price_cents, :condition, :language)
      expect(products_stub).to have_been_requested.once
    end

    it "raises RateLimited on HTTP 429" do
      stub_products.to_return(status: 429)
      expect { client.products(55) }.to raise_error(HttpJson::RateLimited)
    end

    it "returns no listings when the response is not grouped by blueprint" do
      stub_products.to_return(status: 200, body: "[]")
      expect(client.products(55)).to eq([])
    end

    it "reports a CardTrader 404 as an upstream error, not as a missing card" do
      stub_products.to_return(status: 404)
      expect { client.products(55) }.to raise_error(an_instance_of(HttpJson::Error))
    end

    it "raises Unauthorized when the token is rejected" do
      stub_products.to_return(status: 401)
      expect { client.products(55) }.to raise_error(HttpJson::Unauthorized)
    end
  end
end
