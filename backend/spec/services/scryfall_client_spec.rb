require "rails_helper"

RSpec.describe ScryfallClient do
  let(:client) { described_class.new }
  let(:card) { JSON.parse(fixture("scryfall_card")) }

  it "sends the User-Agent and Accept headers Scryfall requires" do
    stub = stub_request(:get, "https://api.scryfall.com/cards/autocomplete").with(
      query: { q: "sol" },
      headers: { "User-Agent" => "CardFinder/1.0", "Accept" => "application/json" }
    ).to_return(status: 200, body: { data: [ "Sol Ring" ] }.to_json)

    expect(client.autocomplete("sol")).to eq([ "Sol Ring" ])
    expect(stub).to have_been_requested
  end

  it "keeps only paper printings" do
    stub_request(:get, "https://api.scryfall.com/cards/search")
      .with(query: { q: "oracleid:aaaaaaaa", unique: "prints", order: "released" })
      .to_return(json_response("scryfall_prints"))
    expect(client.paper_prints(card).pluck("set")).to eq(%w[cmr dfc])
  end

  it "never follows a prints URI outside Scryfall" do
    tampered = card.merge("prints_search_uri" => "https://evil.example/steal")
    expect { client.paper_prints(tampered) }.to raise_error(HttpJson::Error, /Unexpected/)
  end

  it "maps network failures to HttpJson::Error" do
    stub_request(:get, %r{/cards/named}).to_timeout
    expect { client.card_named("Sol Ring") }.to raise_error(HttpJson::Error)
  end
end
