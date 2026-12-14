# Read-only client for the public Scryfall API (https://scryfall.com/docs/api).
class ScryfallClient
  BASE_URL = "https://api.scryfall.com".freeze
  # Scryfall requires both headers on every request.
  HEADERS = { "User-Agent" => "CardFinder/1.0", "Accept" => "application/json" }.freeze
  # Scryfall asks for no more than ~10 requests per second.
  THROTTLE = Throttle.new(0.1)
  # Scryfall prices are refreshed once a day; card data changes even less.
  CACHE_TTL = 6.hours

  def initialize(throttle: THROTTLE)
    @throttle = throttle
  end

  def autocomplete(query)
    cached("autocomplete/#{query.downcase}") { get("#{BASE_URL}/cards/autocomplete", q: query).fetch("data") }
  end

  def card_named(name)
    cached("named/#{name.downcase}") { get("#{BASE_URL}/cards/named", fuzzy: name) }
  end

  def card(scryfall_id)
    cached("card/#{scryfall_id}") { get("#{BASE_URL}/cards/#{scryfall_id}") }
  end

  # Paper printings of a card, newest first (Scryfall's prints URI already sorts by release).
  # Known limit: first result page only (175 prints); follow `next_page` if basic lands matter.
  def paper_prints(card)
    uri = card.fetch("prints_search_uri")
    # The URI comes from an upstream response: never follow it off Scryfall.
    raise HttpJson::Error, "Unexpected prints URI" unless uri.start_with?("#{BASE_URL}/")

    cached("prints/#{card.fetch('oracle_id')}") do
      get(uri).fetch("data").reject { |print| print["digital"] }
    end
  end

  private

  def get(url, params = {})
    @throttle.wait
    HttpJson.get(url, params:, headers: HEADERS)
  rescue HttpJson::Unauthorized
    # Scryfall needs no credentials: a 401/403 is an upstream problem, not our token.
    raise HttpJson::Error, "Scryfall refused the request"
  end

  def cached(key, &)
    Rails.cache.fetch("scryfall/#{key}", expires_in: CACHE_TTL, &)
  end
end
