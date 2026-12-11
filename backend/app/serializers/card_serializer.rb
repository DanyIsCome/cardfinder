# Shapes Scryfall objects into the small JSON the frontend needs.
module CardSerializer
  def self.card(card, prints)
    {
      name: card["name"],
      type_line: card["type_line"],
      image_url: image_url(card),
      prints: prints.map { |print| print(print) }
    }
  end

  def self.print(print)
    {
      id: print["id"],
      set_code: print["set"],
      set_name: print["set_name"],
      collector_number: print["collector_number"],
      released_at: print["released_at"],
      rarity: print["rarity"],
      finishes: print["finishes"],
      image_url: image_url(print),
      thumbnail_url: image_url(print, size: "small"),
      # Cardmarket reference prices as published daily by Scryfall (EUR).
      cardmarket: {
        eur: print.dig("prices", "eur"),
        eur_foil: print.dig("prices", "eur_foil"),
        url: cardmarket_url(print.dig("purchase_uris", "cardmarket"))
      }
    }
  end

  # Upstream URLs end up in an href: only plain https links get through.
  def self.https_url(url)
    url if url.is_a?(String) && url.start_with?("https://")
  end

  # Scryfall tags its Cardmarket links with referrer=scryfall and utm_* parameters.
  # Cardmarket's Cloudflare blocks those links when the visit does not come from
  # Scryfall, so they are removed; the product id and search string are kept.
  def self.cardmarket_url(url)
    url = https_url(url)
    return unless url

    uri = URI.parse(url)
    params = URI.decode_www_form(uri.query.to_s).reject { |key, _| key == "referrer" || key.start_with?("utm_") }
    uri.query = params.empty? ? nil : URI.encode_www_form(params)
    uri.to_s
  rescue URI::InvalidURIError
    nil
  end

  # Double-faced cards keep their images on each face.
  # Sizes: "normal" (488x680) for the card page, "small" (146x204) for thumbnails.
  def self.image_url(card, size: "normal")
    (card["image_uris"] || card.dig("card_faces", 0, "image_uris"))&.fetch(size, nil)
  end
end
