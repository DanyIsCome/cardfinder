require "rails_helper"

RSpec.describe OfferSummary do
  subject(:summary) { described_class.call(JSON.parse(fixture("cardtrader_products"))["55"]) }

  it "ignores sellers on vacation and graded listings" do
    expect(summary[:offers_count]).to eq(3)
    expect(summary[:cheapest]).to include(price_cents: 120, condition: "Slightly Played", language: "it")
  end

  it "reports the minimum price per condition and finish, best condition first" do
    expect(summary[:by_condition]).to eq([
      { condition: "Near Mint", foil: false, min_price_cents: 150, offers: 1 },
      { condition: "Near Mint", foil: true, min_price_cents: 480, offers: 1 },
      { condition: "Slightly Played", foil: false, min_price_cents: 120, offers: 1 }
    ])
  end

  it "reports the minimum price per language, cheapest first" do
    expect(summary[:by_language]).to eq([
      { language: "it", min_price_cents: 120, offers: 1 },
      { language: "en", min_price_cents: 150, offers: 2 }
    ])
  end

  context "with a language selected" do
    subject(:summary) { described_class.call(JSON.parse(fixture("cardtrader_products"))["55"], language: "en") }

    it "limits the count, cheapest offer and conditions to that language" do
      expect(summary[:offers_count]).to eq(2)
      expect(summary[:cheapest]).to include(price_cents: 150, language: "en")
      expect(summary[:by_condition].map { |row| row[:min_price_cents] }).to eq([ 150, 480 ])
    end

    it "keeps every language in the language list, so the user can switch" do
      expect(summary[:by_language].map { |row| row[:language] }).to eq(%w[it en])
    end
  end

  it "takes the currency from the listings" do
    expect(summary[:currency]).to eq("EUR")
  end

  it "falls back to the flat price_cents field" do
    product = { "price_cents" => 300, "price_currency" => "USD", "properties_hash" => { "condition" => "Played" } }
    expect(described_class.call([ product ])).to include(currency: "USD", cheapest: include(price_cents: 300))
  end

  it "skips listings without a price or with null properties" do
    products = [ { "properties_hash" => { "condition" => "Played" } },
                 { "price" => { "cents" => 200, "currency" => "EUR" }, "properties_hash" => nil } ]
    expect(described_class.call(products)).to include(offers_count: 1, cheapest: include(price_cents: 200, condition: nil))
  end

  it "handles a blueprint without offers" do
    expect(described_class.call([])).to eq(currency: nil, offers_count: 0, cheapest: nil, by_condition: [], by_language: [])
  end
end
