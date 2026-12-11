require "rails_helper"

RSpec.describe CardSerializer do
  it "drops purchase links that are not plain https" do
    print = { "purchase_uris" => { "cardmarket" => "javascript:alert(1)" } }
    expect(described_class.print(print)[:cardmarket][:url]).to be_nil
  end

  it "takes the image of the first face for double-faced cards" do
    card = { "card_faces" => [ { "image_uris" => { "normal" => "https://img/front.jpg" } } ] }
    expect(described_class.image_url(card)).to eq("https://img/front.jpg")
  end
end
