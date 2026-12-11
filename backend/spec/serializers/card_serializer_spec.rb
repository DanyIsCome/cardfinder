require "rails_helper"

RSpec.describe CardSerializer do
  it "strips the tracking parameters Cardmarket blocks when they do not come from Scryfall" do
    url = "https://www.cardmarket.com/en/Magic/Products?idProduct=919617&referrer=scryfall" \
          "&utm_campaign=card_prices&utm_medium=text&utm_source=scryfall"
    print = { "purchase_uris" => { "cardmarket" => url } }

    expect(described_class.print(print)[:cardmarket][:url])
      .to eq("https://www.cardmarket.com/en/Magic/Products?idProduct=919617")
  end

  it "drops purchase links that are not plain https" do
    print = { "purchase_uris" => { "cardmarket" => "javascript:alert(1)" } }
    expect(described_class.print(print)[:cardmarket][:url]).to be_nil
  end

  it "takes the image of the first face for double-faced cards" do
    card = { "card_faces" => [ { "image_uris" => { "normal" => "https://img/front.jpg" } } ] }
    expect(described_class.image_url(card)).to eq("https://img/front.jpg")
  end
end
